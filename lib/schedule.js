import ICAL from 'ical.js';

// Reads a stream calendar (iCalendar text) into the schedule the site shows.
// The calendar itself is built from the dashboard's Streams tab (lib/streams.js).

const ZONE = 'America/New_York';
const MAX_UPCOMING = 6;
const HORIZON_DAYS = 90;

// Floating times and all-day dates are treated as Eastern time.
export function instant(time) {
  if (!time.isDate && time.zone && time.zone.tzid !== 'floating') return time.toJSDate().getTime();
  const wall = Date.UTC(time.year, time.month - 1, time.day, time.hour || 0, time.minute || 0, time.second || 0);
  let result = wall;
  for (let i = 0; i < 3; i++) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
      timeZone: ZONE, year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23',
    }).formatToParts(result).map(p => [p.type, p.value]));
    result += wall - Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  }
  return result;
}

// Monday 00:00 Eastern of the week containing `now`, plus the following Monday.
export function weekBounds(now = Date.now()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: ZONE, year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short',
  }).formatToParts(now).map(p => [p.type, p.value]));
  const back = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(parts.weekday);
  const day = offset => {
    const d = new Date(Date.UTC(+parts.year, +parts.month - 1, +parts.day - back + offset));
    return { isDate: true, year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
  };
  const first = day(0);
  return {
    start: instant(first),
    end: instant(day(7)),
    label: `${first.year}-${String(first.month).padStart(2, '0')}-${String(first.day).padStart(2, '0')}`,
  };
}

export function streamSchedule(ics, now = Date.now(), max = MAX_UPCOMING) {
  const calendar = new ICAL.Component(ICAL.parse(ics));
  if (calendar.name !== 'vcalendar') throw new Error('Invalid calendar');
  for (const tz of calendar.getAllSubcomponents('vtimezone')) ICAL.TimezoneService.register(new ICAL.Timezone(tz));

  const horizon = now + HORIZON_DAYS * 86400000;
  const week = weekBounds(now);
  const found = new Map();
  const components = calendar.getAllSubcomponents('vevent');

  const dropped = new Map();
  function add(event, start, end, occurrence = null) {
    const startsAt = instant(start);
    const endsAt = Math.max(startsAt, instant(end));
    if (!Number.isFinite(startsAt) || endsAt <= week.start || startsAt > horizon) return;
    // Cancelled streams stay off "next" and "upcoming" (so countdowns and reminders skip them),
    // but are listed separately so the home page can say they're cancelled instead of quietly vanishing
    if (event.component.getFirstPropertyValue('status') === 'CANCELLED') {
      const note = String(event.component.getFirstPropertyValue('x-dismeigh-cancel-note') || '').trim().slice(0, 140);
      dropped.set(`${event.uid}|${startsAt}`, { id: event.uid, title: (event.summary || 'Stream').trim(), note, start: new Date(startsAt).toISOString(), end: new Date(endsAt).toISOString(), allDay: start.isDate, done: endsAt <= now });
      return;
    }
    const title = (event.summary || 'Stream').trim();
    // Recap link: the event's URL field, or the first https link in its description
    const description = (event.description || '').trim();
    let link = String(event.component.getFirstPropertyValue('url') || '').trim();
    if (!/^https:\/\//i.test(link)) link = (description.match(/https:\/\/[^\s<>"']+/i) || [''])[0];
    const recurrence = event.recurrenceId || occurrence;
    const id = (event.uid || `${title.toLowerCase()}|${startsAt}`) +
      (recurrence ? `::${new Date(instant(recurrence)).toISOString()}` : '');
    const late = Number(event.component.getFirstPropertyValue('x-dismeigh-late')) || 0;
    found.set(id, {
      id, title,
      ...(late ? { late, lateNote: String(event.component.getFirstPropertyValue('x-dismeigh-late-note') || '').trim().slice(0, 140) } : {}),
      description,
      link: link || null,
      start: new Date(startsAt).toISOString(),
      end: new Date(endsAt).toISOString(),
      allDay: start.isDate,
      live: startsAt <= now && now < endsAt,
      done: endsAt <= now,
    });
  }

  for (const component of components) {
    if (component.hasProperty('recurrence-id')) continue;
    const event = new ICAL.Event(component);
    if (!event.isRecurring()) { add(event, event.startDate, event.endDate); continue; }
    for (const exception of components.filter(c => c.hasProperty('recurrence-id') && c.getFirstPropertyValue('uid') === event.uid)) {
      const e = new ICAL.Event(exception);
      event.relateException(e);
    }
    const iterator = event.iterator();
    for (let i = 0; i < 5000; i++) {
      const occurrence = iterator.next();
      if (!occurrence || instant(occurrence) > horizon) break;
      const details = event.getOccurrenceDetails(occurrence);
      add(details.item, details.startDate, details.endDate, occurrence);
    }
  }

  const all = [...found.values()].sort((a, b) => a.start.localeCompare(b.start));
  const upcoming = all.filter(e => !e.done).slice(0, max || MAX_UPCOMING);
  const thisWeek = all.filter(e => {
    const t = Date.parse(e.start);
    return t >= week.start && t < week.end;
  });
  // This week's cancelled streams, plus any coming up (for the board and a "cancelled" notice)
  const cancelled = [...dropped.values()].sort((a, b) => a.start.localeCompare(b.start))
    .filter(e => Date.parse(e.start) < week.end || !e.done).slice(0, 12);
  return { next: upcoming[0] || null, upcoming, week: { start: week.label, events: thisWeek }, cancelled };
}
