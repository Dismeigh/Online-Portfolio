// dmGet: one fetch per address per page view, shared by every script that asks (same code in app.js, home.js and
// log.js; whichever loads first defines it). Each caller gets its own copy. { fresh: true } asks the server again.
window.dmGet = window.dmGet || ((url, { fresh = false, cache } = {}) => {
  const memo = window.dmGet.memo || (window.dmGet.memo = new Map());
  if (fresh || !memo.has(url)) memo.set(url, fetch(url, cache ? { cache } : undefined).then(r => (r.ok ? r.json() : null)).catch(() => null));
  return memo.get(url).then(d => (d == null ? null : typeof structuredClone === 'function' ? structuredClone(d) : JSON.parse(JSON.stringify(d))));
});
// Home page scripts (moved out of index.html so browsers can cache them). Order matters: same order as before.
// Error reports: if a script on this site breaks, send a short note to the dashboard (no personal info, max 5 per page)
if (!window.__dismeighErrors) {
  window.__dismeighErrors = true;
  const sent = new Set();
  const report = (msg, src, line) => {
    try {
      if (!msg || !src || sent.size >= 5 || location.hostname === 'localhost') return;
      const u = new URL(src, location.href); if (u.origin !== location.origin) return;
      const key = `${msg}|${u.pathname}|${line}`; if (sent.has(key)) return; sent.add(key);
      fetch('/api/errors', { method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: true,
        body: JSON.stringify({ msg: String(msg).slice(0, 300), src: u.pathname, line: line || 0, page: location.pathname }) }).catch(() => {});
    } catch {}
  };
  addEventListener('error', e => { if (e.error || e.message) report(e.message || String(e.error), e.filename, e.lineno); });
  addEventListener('unhandledrejection', e => {
    const r = e.reason, stack = String(r?.stack || ''), m = stack.match(/(https?:\/\/[^\s)]+?):(\d+):\d+/);
    if (m) report(r?.message || String(r), m[1], Number(m[2]));
  });
}
    // Footer year
    document.getElementById('year').textContent = new Date().getFullYear();

    // Twitch live/offline status
    const streamStatus = document.getElementById('stream-status');
    const streamStatusCopy = document.getElementById('stream-status-copy');

    function setStreamStatus(state, message) {
      streamStatus.classList.remove('is-live', 'is-offline', 'is-checking');
      streamStatus.classList.add(`is-${state}`);
      streamStatusCopy.textContent = message;
    }

    // /api/live: the site's own Twitch check (functions/api/live.js)
    async function refreshStreamStatus() {
      setStreamStatus('checking', 'Checking the signal...');

      try {
        const response = await fetch('/api/live', { cache: 'no-store' });
        const data = response.ok ? await response.json() : null;

        if (data && data.live) {
          window.dispatchEvent(new CustomEvent('dismeigh:uptime', { detail: data }));
          setStreamStatus('live', 'Live now. Come watch the questionable decisions happen in real time.');
        } else {
          setStreamStatus('offline', 'Probably cooking something');
        }
      } catch {
        setStreamStatus('offline', 'Probably cooking something');
      }
    }

    refreshStreamStatus();
    window.setInterval(refreshStreamStatus, 120000);

    // Streaming streak (only when Dismeigh chose to show it, from 2 weeks up)
    fetch('/api/streak').then(r => (r.ok ? r.json() : null)).then(d => {
      if (!d?.show) return;
      document.getElementById('streak-weeks').textContent = String(Number(d.weeks) || 0);
      document.getElementById('streak-row').hidden = false;
    }).catch(() => {});

    // On this day: today's date in earlier years (nothing until there's a past year to look back on)
    fetch('/api/onthisday').then(r => (r.ok ? r.json() : null)).then(d => {
      const it = d?.items?.[0]; if (!it?.text) return;
      const a = document.getElementById('otd-text'); a.textContent = it.text;
      a.href = /^\/[\w\-/#]*$/.test(it.link || '') ? it.link : '/cat/';
      document.getElementById('otd-row').hidden = false;
    }).catch(() => {});

    // Stream schedule from the calendar (served by functions/api/schedule.js on Cloudflare Pages).
    // Fills the "Next Stream" console row and the weekly Episode Guide board.
    const nextStreamRow = document.getElementById('next-stream');
    const board = document.getElementById('schedule-board');
    const weekLabel = document.getElementById('schedule-week');
    const scheduleFallback = document.getElementById('schedule-fallback');
    const scheduleNote = document.getElementById('schedule-note');
    const zone = 'America/New_York';
    const dayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

    function dayKey(date) {
      return new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
    }

    // Viewers outside Eastern time see times in their own time zone, with Eastern alongside.
    // Preview another zone with ?tz=America/Los_Angeles (or Europe/London, Asia/Tokyo...)
    const viewerZone = (() => {
      const asked = new URLSearchParams(location.search).get('tz');
      for (const z of [asked, Intl.DateTimeFormat().resolvedOptions().timeZone]) {
        if (!z) continue;
        try { new Intl.DateTimeFormat('en-US', { timeZone: z }); return z; } catch {}
      }
      return zone;
    })();
    const stamp = (date, z) => new Intl.DateTimeFormat('en-CA', { timeZone: z, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date);
    const isEastern = date => stamp(date, viewerZone) === stamp(date, zone);
    const zoneName = (date, z) => new Intl.DateTimeFormat('en-US', { timeZone: z, timeZoneName: 'short' }).formatToParts(date).find(p => p.type === 'timeZoneName')?.value || '';

    // The viewer's time, with a weekday added if it lands on a different day than in Eastern
    function localTime(date) {
      const t = clockTime(date, viewerZone);
      const dayHere = new Intl.DateTimeFormat('en-CA', { timeZone: viewerZone }).format(date);
      if (dayHere === dayKey(date)) return t;
      return `${new Intl.DateTimeFormat('en-US', { timeZone: viewerZone, weekday: 'short' }).format(date)} ${t}`;
    }

    function clockTime(date, z = zone) {
      const parts = new Intl.DateTimeFormat('en-US', { timeZone: z, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).formatToParts(date);
      const get = type => parts.find(p => p.type === type)?.value || '';
      const minutes = get('minute') === '00' ? '' : `:${get('minute')}`;
      return `${get('hour')}${minutes} ${get('dayPeriod')} ${get('timeZoneName')}`.trim();
    }

    function streamWhen(event) {
      const start = new Date(event.start);
      const today = new Date();
      const tomorrow = new Date(today.getTime() + 86400000);
      // Today/Tomorrow and the time are in the viewer's own zone (Eastern added when that differs)
      const z = event.allDay ? zone : viewerZone;
      const key = d => new Intl.DateTimeFormat('en-CA', { timeZone: z }).format(d);
      let day = new Intl.DateTimeFormat('en-US', { timeZone: z, weekday: 'short', month: 'short', day: 'numeric' }).format(start);
      if (key(start) === key(today)) day = 'Today';
      else if (key(start) === key(tomorrow)) day = 'Tomorrow';
      if (event.allDay) return day;
      return isEastern(start) ? `${day} · ${clockTime(start)}` : `${day} · ${clockTime(start, viewerZone)} (${clockTime(start)})`;
    }

    function escapeHtml(text) {
      return String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    function weekDays(startLabel) {
      const [y, m, d] = startLabel.split('-').map(Number);
      return dayNames.map((name, i) => {
        const date = new Date(Date.UTC(y, m - 1, d + i));
        return {
          name,
          key: date.toISOString().slice(0, 10),
          short: `${date.getUTCMonth() + 1}/${date.getUTCDate()}`,
        };
      });
    }

    // "Add to my calendar" for one stream: a Google Calendar link, or an .ics file for Apple/Outlook
    const addEvents = [];
    const icsTime = iso => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const googleAdd = e => `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`Dismeigh: ${e.title}`)}&dates=${icsTime(e.start)}/${icsTime(e.end || e.start)}&details=${encodeURIComponent('Live on Twitch: https://twitch.tv/dismeigh')}&location=${encodeURIComponent('https://twitch.tv/dismeigh')}`;
    document.addEventListener('click', ev => {
      const b = ev.target.closest('[data-ics]'); if (!b) return;
      const e = addEvents[Number(b.dataset.ics)]; if (!e) return;
      const esc = t => String(t).replace(/\\/g, '\\\\').replace(/[;,]/g, m => '\\' + m).replace(/\r?\n/g, ' ');
      const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Dismeigh//Stream//EN', 'BEGIN:VEVENT', `UID:dismeigh-stream-${icsTime(e.start)}@denizen-dismeigh.com`, `DTSTAMP:${icsTime(new Date().toISOString())}`,
        `DTSTART:${icsTime(e.start)}`, `DTEND:${icsTime(e.end || e.start)}`, `SUMMARY:${esc(`Dismeigh: ${e.title}`)}`, 'URL:https://twitch.tv/dismeigh', 'DESCRIPTION:Live on Twitch: https://twitch.tv/dismeigh',
        'BEGIN:VALARM', 'TRIGGER:-PT15M', 'ACTION:DISPLAY', 'DESCRIPTION:Dismeigh goes live in 15 minutes', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
      a.download = `dismeigh-${e.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'stream'}.ics`;
      document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    });

    function renderBoard(week) {
      addEvents.length = 0;
      const days = weekDays(week.start);
      const todayKey = dayKey(new Date());
      weekLabel.textContent = `Week of ${days[0].short} to ${days[6].short}`;

      board.innerHTML = days.map(day => {
        const off = cancelledList.filter(e => dayKey(new Date(e.start)) === day.key).map(e => ({ ...e, cancelled: true }));
        const events = [...week.events.filter(e => dayKey(new Date(e.start)) === day.key), ...off].sort((a, b) => a.start.localeCompare(b.start));
        const kept = events.filter(e => !e.cancelled);
        const state = kept.some(e => e.live) ? 'is-live'
          : kept.length && kept.every(e => e.done) ? 'is-done'
          : kept.length ? 'is-on' : off.length ? 'is-cancelled' : 'is-off';
        const isToday = day.key === todayKey ? ' is-today' : '';
        const shows = events.length
          ? events.map(e => e.cancelled ? `
              <span class="show show-cancelled">
                <span class="show-title"><s>${escapeHtml(e.title)}</s></span>
                <span class="show-time">Cancelled</span>
                ${e.note ? `<span class="show-cancel-note">${escapeHtml(e.note)}</span>` : ''}
              </span>` : `
              <span class="show">
                <span class="show-title">${escapeHtml(e.title)}</span>
                <span class="show-time">${e.live ? 'On air now' : e.allDay ? 'All day' : isEastern(new Date(e.start)) ? clockTime(new Date(e.start)) : `${localTime(new Date(e.start))}<small class="show-et">${clockTime(new Date(e.start))}</small>`}</span>
                ${e.late > 0 && !e.done && !e.live ? `<span class="show-late">Running ${Number(e.late)} min late${e.lateNote ? ` &middot; ${escapeHtml(e.lateNote)}` : ''}</span>` : ''}
                ${!e.done && !e.live && !e.allDay ? `<span class="show-add"><a href="${escapeHtml(googleAdd(e))}" target="_blank" rel="noopener noreferrer" aria-label="Add ${escapeHtml(e.title)} to Google Calendar">+ Google</a> <button type="button" data-ics="${addEvents.push(e) - 1}" aria-label="Add ${escapeHtml(e.title)} to Apple or Outlook calendar">+ Apple/Outlook</button></span>` : ''}
                ${e.done && /^https:\/\//i.test(e.link || '') ? `<a class="show-recap" href="${escapeHtml(e.link)}" target="_blank" rel="noopener noreferrer">${/clip/i.test(e.link) ? 'Clip of the night' : 'Watch the VOD'} <span aria-hidden="true">&rarr;</span></a>` : ''}
              </span>`).join('')
          : '<span class="show show-off"><span class="show-title">Off night / rest day</span></span>';
        const badge = state === 'is-live' ? '<span class="day-badge">Live</span>'
          : isToday ? '<span class="day-badge">Today</span>' : '';
        return `
          <li class="day-row ${state}${isToday}">
            <span class="day-name">${day.name}<small>${day.short}</small>${badge}</span>
            <span class="day-shows">${shows}</span>
          </li>`;
      }).join('');
    }

    // Cancelled streams (marked in the dashboard): crossed out on the board, plus a notice when one was coming up soon
    let cancelledList = [];
    function cancelWhose(e) {
      const start = new Date(e.start), key = d => new Intl.DateTimeFormat('en-CA', { timeZone: viewerZone }).format(d);
      if (key(start) === key(new Date())) return Number(new Intl.DateTimeFormat('en-US', { timeZone: viewerZone, hour: 'numeric', hourCycle: 'h23' }).format(start)) >= 17 ? 'Tonight\u2019s' : 'Today\u2019s';
      if (key(start) === key(new Date(Date.now() + 86400000))) return 'Tomorrow\u2019s';
      return `${new Intl.DateTimeFormat('en-US', { timeZone: viewerZone, weekday: 'long' }).format(start)}\u2019s`;
    }
    function showCancelled() {
      const row = document.getElementById('stream-cancelled'); if (!row) return;
      const soon = cancelledList.find(e => !e.allDay && Date.parse(e.end) > Date.now() && Date.parse(e.start) - Date.now() < 36 * 3600000);
      row.hidden = !soon; if (!soon) return;
      document.getElementById('cancel-title').textContent = `${cancelWhose(soon)} stream (${soon.title}) is cancelled`;
      const note = document.getElementById('cancel-note');
      note.textContent = soon.note || ''; note.hidden = !soon.note;
    }

    // Running late (set in the dashboard): that night's start time has already moved; say so, with the old time
    function showLate(next) {
      const row = document.getElementById('stream-late'); if (!row) return;
      const on = !!(next && next.late > 0 && !next.live && !next.allDay);
      row.hidden = !on; if (!on) return;
      const start = new Date(next.start), was = new Date(start.getTime() - next.late * 60000);
      const t = d => isEastern(start) ? clockTime(d) : clockTime(d, viewerZone);
      document.getElementById('late-title').textContent = `${cancelWhose(next)} stream starts at ${t(start)} instead of ${t(was)}`;
      const note = document.getElementById('late-note');
      note.textContent = next.lateNote || ''; note.hidden = !next.lateNote;
    }

    function showSchedule(data, isSample = false) {
      const events = Array.isArray(data.upcoming) ? data.upcoming : [];
      const next = events[0];
      showLate(next);
      cancelledList = (Array.isArray(data.cancelled) ? data.cancelled : []).filter(e => e && typeof e.start === 'string' && typeof e.title === 'string');
      showCancelled();

      document.getElementById('next-stream-label').textContent = next?.live ? 'On Now' : 'Next Stream';
      document.getElementById('next-stream-title').textContent = next ? next.title : 'Nothing on the calendar yet';
      document.getElementById('next-stream-time').textContent = next
        ? (next.live ? 'Happening right now' : streamWhen(next))
        : 'Follow on Twitch for go-live alerts';
      nextStreamRow.hidden = false;
      nextStreamEvent = next || null;
      updateCountdown();

      // Wanted poster for the next game on the calendar
      const wanted = document.getElementById('wanted');
      if (next) {
        document.getElementById('wanted-poster-game').textContent = next.title;
        document.getElementById('wanted-game').textContent = next.title;
        document.getElementById('wanted-label').textContent = next.live ? 'Caught live right now' : 'Next on the docket';
        document.getElementById('wanted-when').textContent = next.live ? 'On Twitch now' : streamWhen(next);
        wanted.hidden = false;
      } else {
        wanted.hidden = true;
      }

      if (data.week && Array.isArray(data.week.events)) {
        renderBoard(data.week);
        const sample = new Date(data.week.events.find(e => !e.allDay)?.start || Date.now());
        if (!isEastern(sample)) scheduleNote.textContent = `Times are in your time zone (${zoneName(sample, viewerZone)}), with Eastern underneath. The days follow Eastern time. This board updates itself from the stream calendar.`;
        board.hidden = false;
        scheduleFallback.hidden = true;
      }
      if (isSample) scheduleNote.textContent = 'Sample week shown for this preview. On the live site this board reads your calendar.';
    }

    // Countdown to the next stream ("in 2d 4h"), ticking every 30 seconds
    let nextStreamEvent = null;
    const countdown = document.getElementById('next-stream-countdown');

    function updateCountdown() {
      if (!countdown) return;
      const event = nextStreamEvent;
      if (!event || event.allDay) { countdown.hidden = true; return; }
      const now = Date.now();
      const start = Date.parse(event.start);
      const end = Date.parse(event.end);
      let text;
      if (now >= start && now < end) text = 'On air now';
      else if (now >= end) { countdown.hidden = true; return; }
      else {
        const mins = Math.max(1, Math.round((start - now) / 60000));
        const d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), m = mins % 60;
        text = d ? `in ${d}d ${h}h` : h ? `in ${h}h ${m}m` : `in ${m}m`;
      }
      countdown.textContent = text;
      countdown.classList.toggle('is-live', text === 'On air now');
      countdown.hidden = false;
    }
    window.setInterval(updateCountdown, 30000);

    // Countdown takeover: the last 15 minutes before a scheduled stream. Preview with ?countdown=1
    const launch = document.getElementById('launch-bar');
    const launchClock = document.getElementById('launch-clock');
    const launchLabel = document.getElementById('launch-label');
    const launchGame = document.getElementById('launch-game');
    let launchPreviewStart = null;
    try { if (new URLSearchParams(location.search).get('countdown') === '1') launchPreviewStart = Date.now() + (12 * 60 + 34) * 1000; } catch {}
    function updateLaunch() {
      const live = document.getElementById('stream-status')?.classList.contains('is-live');
      const event = launchPreviewStart ? { start: new Date(launchPreviewStart).toISOString(), title: nextStreamEvent?.title || 'Phasmophobia' } : nextStreamEvent;
      if (!event || event.allDay || live) { launch.hidden = true; return; }
      const left = Date.parse(event.start) - Date.now();
      // show from 15 minutes before until 15 minutes after the scheduled start (or until the stream goes live)
      if (left > 15 * 60000 || left < -15 * 60000) { launch.hidden = true; return; }
      if (left > 0) {
        const secs = Math.ceil(left / 1000);
        launchLabel.textContent = 'Going live in';
        launchClock.textContent = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
      } else {
        launchLabel.textContent = 'Starting any second';
        launchClock.textContent = '';
      }
      launchGame.textContent = event.title ? `${event.title} · ` : '';
      launch.hidden = false;
    }
    setInterval(updateLaunch, 1000);
    updateLaunch();

    async function refreshSchedule() {
      try {
        const data = await window.dmGet('/api/schedule', { cache: 'no-store', fresh: refreshSchedule.ran === true }); refreshSchedule.ran = true;
        if (!data) throw new Error('schedule unavailable');
        showSchedule(data);
      } catch {
        if (window.SCHEDULE_SAMPLE) return showSchedule(window.SCHEDULE_SAMPLE(), true);
        nextStreamRow.hidden = true;
        document.getElementById('stream-cancelled').hidden = true;
        document.getElementById('stream-late').hidden = true;
        board.hidden = true;
        weekLabel.textContent = '';
        scheduleFallback.hidden = false;
      }
    }

    refreshSchedule();
    window.setInterval(refreshSchedule, 300000);

    // Copy calendar link
    const copyCalendar = document.getElementById('copy-calendar-link');
    copyCalendar?.addEventListener('click', async () => {
      const label = copyCalendar.querySelector('span');
      try {
        await navigator.clipboard.writeText(copyCalendar.dataset.link);
        label.textContent = 'Link copied';
      } catch {
        label.textContent = copyCalendar.dataset.link;
      }
      window.setTimeout(() => { label.textContent = 'Copy link'; }, 2500);
    });

    // Title-card wipe: plays once per section, the first time it scrolls into view
    const sweepTargets = document.querySelectorAll('.sweep');

    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('in-view');
          io.unobserve(entry.target);
        }
      }
    }, { threshold: 0.25 });

    sweepTargets.forEach(el => io.observe(el));

    // Local gaming clip carousel
    const clipCarousel = document.querySelector('.clip-carousel');
    const clipFrame = document.querySelector('.clip-frame');
    const clipPanels = [...document.querySelectorAll('.clip-panel')];
    const clipDots = [...document.querySelectorAll('.clip-dot')];
    const clipVideos = [...document.querySelectorAll('.clip-panel video')];
    const clipPrev = document.querySelector('.clip-arrow-prev');
    const clipNext = document.querySelector('.clip-arrow-next');
    let activeClip = 0;
    let clipAdvanceTimer;
    let clipCarouselInView = false;
    let clipMuted = true;
    let clipVolume = 1;
    let syncingClipAudio = false;
    let clipTouchStartX = 0;
    let clipTouchStartY = 0;
    let clipTouchDirection = 0;

    function getActiveClipVideo() {
      return clipPanels[activeClip]?.querySelector('video');
    }

    function playActiveClip() {
      if (!clipCarouselInView) return;

      const video = getActiveClipVideo();
      if (!video) return;

      video.muted = clipMuted;
      video.volume = clipVolume;
      video.play().catch(() => {
        // Some browsers still block autoplay until the first user interaction.
      });
    }

    function syncClipAudio(sourceVideo) {
      if (syncingClipAudio) return;

      clipMuted = sourceVideo.muted;
      clipVolume = sourceVideo.volume;
      syncingClipAudio = true;

      clipVideos.forEach((video) => {
        if (video === sourceVideo) return;
        video.muted = clipMuted;
        video.volume = clipVolume;
      });

      syncingClipAudio = false;
    }

    function showClip(index) {
      activeClip = (index + clipPanels.length) % clipPanels.length;

      clipPanels.forEach((panel, panelIndex) => {
        const isActive = panelIndex === activeClip;
        const video = panel.querySelector('video');
        panel.classList.toggle('is-active', isActive);
        panel.classList.remove('is-peeking');

        if (isActive && video) {
          video.currentTime = 0;
        } else if (!isActive) {
          video?.pause();
        }
      });

      clipDots.forEach((dot, dotIndex) => {
        dot.classList.toggle('is-active', dotIndex === activeClip);
      });

      const clipCount = document.getElementById('clip-count');
      if (clipCount) clipCount.textContent = `Clip ${activeClip + 1} of ${clipPanels.length}`;

      playActiveClip();
    }

    function goToClip(index) {
      window.clearTimeout(clipAdvanceTimer);
      showClip(index);
    }

    clipDots.forEach((dot, index) => {
      dot.addEventListener('click', () => goToClip(index));
    });

    clipVideos.forEach((video) => {
      video.addEventListener('volumechange', () => syncClipAudio(video));
      video.addEventListener('ended', () => {
        if (video !== getActiveClipVideo()) return;
        window.clearTimeout(clipAdvanceTimer);
        clipAdvanceTimer = window.setTimeout(() => goToClip(activeClip + 1), 3000);
      });
    });

    clipPrev.addEventListener('click', () => goToClip(activeClip - 1));
    clipNext.addEventListener('click', () => goToClip(activeClip + 1));

    // Share links for clips: /#clip-3 opens the home page right on clip 3
    const clipFromHash = () => {
      const m = /^#clip-(\d{1,2})$/.exec(location.hash); const n = m ? Number(m[1]) : 0;
      if (n < 1 || n > clipPanels.length) return;
      goToClip(n - 1);
      requestAnimationFrame(() => document.getElementById('highlights')?.scrollIntoView({ block: 'start' }));
    };
    addEventListener('hashchange', clipFromHash);
    setTimeout(clipFromHash, 0);
    const shareBtn = document.getElementById('clip-share-btn'), shareMsg = document.getElementById('clip-share-msg');
    shareBtn?.addEventListener('click', async () => {
      const url = `${location.origin}/#clip-${activeClip + 1}`;
      const say = t => { shareMsg.textContent = t; clearTimeout(say.t); say.t = setTimeout(() => { shareMsg.textContent = ''; }, 3000); };
      if (navigator.share && matchMedia('(pointer: coarse)').matches) {
        try { await navigator.share({ title: 'A clip from Dismeigh’s streams', url }); return; } catch (e) { if (e?.name === 'AbortError') return; }
      }
      try { await navigator.clipboard.writeText(url); say('Link copied!'); }
      catch { say(url); }
    });

    function clearClipDrag() {
      clipFrame.classList.remove('is-dragging');
      clipFrame.style.setProperty('--clip-drag-x', '0px');
      clipFrame.style.setProperty('--clip-peek-x', '0px');
      clipPanels.forEach(panel => panel.classList.remove('is-peeking'));
      clipTouchDirection = 0;
    }

    function setClipPeek(direction, dragX) {
      const nextIndex = (activeClip + direction + clipPanels.length) % clipPanels.length;
      const frameWidth = clipFrame.clientWidth || 1;
      const peekX = direction > 0 ? frameWidth + dragX : -frameWidth + dragX;

      clipPanels.forEach((panel, panelIndex) => {
        panel.classList.toggle('is-peeking', panelIndex === nextIndex);
      });

      clipFrame.style.setProperty('--clip-peek-x', `${peekX}px`);
    }

    clipFrame.addEventListener('touchstart', (event) => {
      const [touch] = event.changedTouches;
      clipTouchStartX = touch.clientX;
      clipTouchStartY = touch.clientY;
      window.clearTimeout(clipAdvanceTimer);
    }, { passive: true });

    clipFrame.addEventListener('touchmove', (event) => {
      const [touch] = event.changedTouches;
      const deltaX = touch.clientX - clipTouchStartX;
      const deltaY = touch.clientY - clipTouchStartY;
      const isHorizontalDrag = Math.abs(deltaX) > 12 && Math.abs(deltaX) > Math.abs(deltaY) * 1.2;

      if (!isHorizontalDrag) return;

      event.preventDefault();
      clipTouchDirection = deltaX < 0 ? 1 : -1;

      const frameWidth = clipFrame.clientWidth || 1;
      const limitedX = Math.max(Math.min(deltaX, frameWidth * 0.42), -frameWidth * 0.42);
      clipFrame.classList.add('is-dragging');
      clipFrame.style.setProperty('--clip-drag-x', `${limitedX}px`);
      setClipPeek(clipTouchDirection, limitedX);
    }, { passive: false });

    clipFrame.addEventListener('touchend', (event) => {
      const [touch] = event.changedTouches;
      const deltaX = touch.clientX - clipTouchStartX;
      const deltaY = touch.clientY - clipTouchStartY;
      const isHorizontalSwipe = Math.abs(deltaX) > 48 && Math.abs(deltaX) > Math.abs(deltaY) * 1.35;
      const direction = deltaX < 0 ? 1 : -1;

      clearClipDrag();
      if (!isHorizontalSwipe) return;

      goToClip(activeClip + direction);
    }, { passive: true });

    clipFrame.addEventListener('touchcancel', clearClipDrag, { passive: true });

    const clipObserver = new IntersectionObserver((entries) => {
      const [entry] = entries;
      clipCarouselInView = entry.isIntersecting;

      if (clipCarouselInView) {
        playActiveClip();
      } else {
        window.clearTimeout(clipAdvanceTimer);
        getActiveClipVideo()?.pause();
      }
    }, { threshold: 0.45 });

    clipObserver.observe(clipCarousel);

    // Lightweight cursor glow and click sparks
    const cursorGlow = document.querySelector('.cursor-glow');

    window.addEventListener('pointermove', (event) => {
      document.documentElement.style.setProperty('--cursor-x', `${event.clientX}px`);
      document.documentElement.style.setProperty('--cursor-y', `${event.clientY}px`);
      cursorGlow.classList.add('is-visible');
    });

    window.addEventListener('pointerdown', (event) => {
      if (event.pointerType !== 'mouse') return; // touchscreens get the crosshair shockwave (app.js)
      for (let index = 0; index < 6; index += 1) {
        const spark = document.createElement('span');
        spark.className = 'click-spark';
        spark.style.left = `${event.clientX}px`;
        spark.style.top = `${event.clientY}px`;
        spark.style.setProperty('--spark-angle', `${index * 60}deg`);
        document.body.appendChild(spark);
        spark.addEventListener('animationend', () => spark.remove());
      }
    });
  

  {
    // #1 On-air banner: shown whenever the Twitch check says live
    const bar = document.getElementById('onair-bar');
    const player = document.getElementById('live-player');
    const playerFrame = document.getElementById('live-player-frame');
    const setOnAir = on => {
      bar.hidden = !on;
      // #6 Twitch player: only loaded while live, removed when the stream ends
      player.hidden = !on;
      if (on && !playerFrame.firstChild) {
        const parents = ['www.denizen-dismeigh.com', 'denizen-dismeigh.com', location.hostname]
          .filter((h, i, all) => h && all.indexOf(h) === i).map(h => `parent=${encodeURIComponent(h)}`).join('&');
        const frame = document.createElement('iframe');
        frame.src = `https://player.twitch.tv/?channel=dismeigh&${parents}&muted=true`;
        frame.title = 'Dismeigh live on Twitch';
        frame.allowFullscreen = true;
        frame.setAttribute('allow', 'autoplay; fullscreen');
        playerFrame.appendChild(frame);
      } else if (!on) {
        playerFrame.replaceChildren();
      }
      document.body.classList.toggle('is-onair', on);
      document.documentElement.style.setProperty('--onair-h', on ? bar.offsetHeight + 'px' : '0px');
    };
    window.setOnAir = setOnAir;
    // "Just got here?": tonight so far, for people joining mid-stream (games earlier tonight, stream title, the Your Choice
    // pick, ghost hunts). Only fetched while live.
    const cu = document.getElementById('catchup'), cuList = document.getElementById('catchup-list');
    let cuLive = null, cuTimer = 0;
    const cuEsc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    async function drawCatchup() {
      if (!cuLive) { cu.hidden = true; return; }
      let d = null; try { const r = await fetch('/api/catchup'); if (r.ok) d = await r.json(); } catch {}
      const L = [], now = cuLive.game || '', earlier = (d?.games || []).filter(g => g && g !== now);
      const mins = cuLive.startedAt ? Math.max(0, Math.floor((Date.now() - Date.parse(cuLive.startedAt)) / 60000)) : null;
      if (now) L.push(`Playing <b>${cuEsc(now)}</b>${mins !== null ? ` &middot; live for ${mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`}` : ''}${earlier.length ? ` &middot; earlier tonight: ${earlier.map(cuEsc).join(', ')}` : ''}`);
      if (cuLive.title) L.push(`Tonight&rsquo;s stream: &ldquo;${cuEsc(cuLive.title)}&rdquo;`);
      if (d?.choice) L.push(`Your Choice night: chat picked <b>${cuEsc(d.choice)}</b>`);
      if (d?.ghosts) { const g = d.ghosts; L.push(`Ghost hunts so far: <b>${g.hunts}</b>${g.guessed ? ` &middot; Dismeigh called ${g.right} of ${g.guessed}` : ''}${g.chat ? ` &middot; chat called ${g.chatRight} of ${g.chat}` : ''} &middot; <a href="/ghosts/">tracker</a>`); }
      if (d?.guessing) L.push('<span class="catchup-hot">Guessing is open: type a ghost&rsquo;s name in chat!</span>');
      L.push('New here? Say hi in chat, or read the <a href="/guide/">viewer guide</a>.');
      cuList.innerHTML = L.map(x => `<li>${x}</li>`).join('');
      cu.hidden = false;
    }
    window.addEventListener('dismeigh:uptime', e => { const first = !cuLive; cuLive = e.detail || null; if (first) { drawCatchup(); clearInterval(cuTimer); cuTimer = setInterval(drawCatchup, 120000); } });
    new MutationObserver(() => { if (document.getElementById('stream-status').classList.contains('is-offline')) {  // not on 'checking', so it doesn't flicker every refresh
 cuLive = null; clearInterval(cuTimer); cu.hidden = true; } })
      .observe(document.getElementById('stream-status'), { attributes: true, attributeFilter: ['class'] });
    const status = document.getElementById('stream-status');
    new MutationObserver(() => setOnAir(status.classList.contains('is-live'))).observe(status, { attributes: true, attributeFilter: ['class'] });

    // Now playing: game + time live, shown in the on-air bar
    const detail = document.getElementById('onair-detail');
    let liveSince = null, liveGame = '';
    const renderDetail = () => {
      if (!liveSince) { detail.hidden = true; bar.classList.remove('has-detail'); return; }
      const mins = Math.max(0, Math.floor((Date.now() - liveSince) / 60000));
      const h = Math.floor(mins / 60), m = mins % 60;
      const time = h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
      detail.textContent = [liveGame, time].filter(Boolean).join(' · ');
      detail.hidden = false;
      bar.classList.add('has-detail');
    };
    window.addEventListener('dismeigh:uptime', e => {
      const d = e.detail || {};
      const started = Date.parse(d.startedAt || '');
      liveSince = Number.isFinite(started) ? started : Date.now();
      const g = typeof d.game === 'string' ? d.game.trim() : '';
      liveGame = g && g.length < 80 ? g : '';
      renderDetail();
      // Shared with crew.js so it can spot a crew member live in the same game ("Co-op in progress")
      window.dismeighLiveGame = liveGame;
      window.dispatchEvent(new CustomEvent('dismeigh:livegame', { detail: liveGame }));
    });
    new MutationObserver(() => { if (!status.classList.contains('is-live')) { liveSince = null; renderDetail(); } })
      .observe(status, { attributes: true, attributeFilter: ['class'] });
    window.setInterval(renderDetail, 60000);

    // Twitch follower goal: fills toward the next milestone, then moves the goal up
    const milestones = [50, 100, 200, 250, 500, 750, 1000, 1500, 2000, 2500, 5000, 7500, 10000, 25000, 50000, 100000];
    // Always shown. The count comes from Twitch (via decapi.me); the last good one is remembered on this device, so if
    // the count can't be fetched, the bar shows that one with its date, or says the count is unavailable. Never made up.
    const showGoal = (count, stale) => {
      const target = milestones.find(m => m > count) || Math.ceil((count + 1) / 100000) * 100000;
      const pct = Math.min(100, (count / target) * 100);
      document.getElementById('follow-goal-target').textContent = target.toLocaleString();
      document.getElementById('follow-goal-unit').textContent = ' followers';
      document.getElementById('follow-goal-count').textContent = count.toLocaleString();
      document.getElementById('follow-goal-left').textContent = `${(target - count).toLocaleString()} to go`;
      const bar = document.getElementById('follow-goal-bar');
      bar.setAttribute('aria-valuemax', String(target)); bar.setAttribute('aria-valuenow', String(count));
      const note = document.getElementById('follow-goal-note');
      note.textContent = stale ? `Last checked ${new Date(stale).toLocaleDateString([], { month: 'short', day: 'numeric' })}` : ''; note.hidden = !stale;
      document.getElementById('follow-goal').classList.remove('is-unknown');
      requestAnimationFrame(() => { document.getElementById('follow-goal-fill').style.width = `${pct}%`; });
    };
    async function refreshFollowGoal() {
      let count = NaN;
      try {
        const r = await fetch('https://decapi.me/twitch/followcount/dismeigh', { cache: 'no-store' });
        if (r.ok) count = parseInt((await r.text()).trim(), 10);
      } catch {}
      if (Number.isFinite(count) && count >= 0) {
        try { localStorage.setItem('dm-follow', JSON.stringify({ count, at: Date.now() })); } catch {}
        return showGoal(count, 0);
      }
      let last = null; try { last = JSON.parse(localStorage.getItem('dm-follow') || 'null'); } catch {}
      if (last && Number.isFinite(last.count) && last.count >= 0) return showGoal(last.count, last.at);
      document.getElementById('follow-goal-count').textContent = '\u2014';
      document.getElementById('follow-goal-left').textContent = 'count unavailable right now';
      document.getElementById('follow-goal').classList.add('is-unknown');
    }
    refreshFollowGoal();
    window.setInterval(refreshFollowGoal, 600000);

    // #5 Discord online count
    (async () => {
      try {
        // Public invite info; Discord allows this request from browsers (it blocks Cloudflare servers)
        const r = await fetch('https://discord.com/api/v10/invites/ttKfZbHnsj?with_counts=true');
        if (!r.ok) return;
        const data = await r.json();
        const online = Number(data.approximate_presence_count), members = Number(data.approximate_member_count);
        if (!Number.isFinite(online) || !Number.isFinite(members)) return;
        const el = document.getElementById('discord-count');
        el.textContent = `${online.toLocaleString()} online · ${members.toLocaleString()} members`;
        el.hidden = false;
      } catch {}
    })();

    // #4 Fresh off YouTube: newest uploads, played in place on click
    // Gaming Clip Chaos, YouTube tab: the newest uploads from /api/youtube (cached on the server). Loaded once the page is
    // ready; a player only loads when a thumbnail is pressed (youtube-nocookie), and leaving the tab stops it.
    (async () => {
      const status = document.getElementById('yt-status');
      const fail = () => { status.textContent = ''; status.append('The latest videos didn\u2019t load. ', Object.assign(document.createElement('a'), { href: 'https://youtube.com/@dismeigh', target: '_blank', rel: 'noopener noreferrer', textContent: 'Watch them on YouTube \u2192' })); };
      try {
        const yt = await window.dmGet('/api/youtube');
        if (!yt) return fail();
        const { videos } = yt;
        if (!videos?.length) return fail();
        const row = document.getElementById('yt-row');
        const fmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' });
        videos.forEach((v, i) => {
          const card = document.createElement('article');
          card.className = 'yt-card' + (v.short ? ' is-short' : '');
          const play = document.createElement('button');
          play.type = 'button';
          play.className = 'yt-thumb';
          play.setAttribute('aria-label', `Play: ${v.title}`);
          const img = document.createElement('img');
          img.src = v.thumb; img.alt = ''; img.loading = 'lazy'; img.decoding = 'async'; img.width = 480; img.height = 360;
          play.append(img);
          const badge = document.createElement('span');
          badge.className = 'yt-badge';
          badge.textContent = v.pinned ? 'Featured' : i === videos.findIndex(x => !x.pinned) ? 'Latest' : (v.short ? 'Short' : 'Video');
          play.append(badge);
          const title = document.createElement('h4');
          const link = document.createElement('a');
          link.href = v.url; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = v.title;
          title.append(link);
          const date = document.createElement('p');
          date.className = 'yt-date';
          date.textContent = Date.parse(v.published) ? fmt.format(new Date(v.published)) : '';
          play.addEventListener('click', () => {
            const frame = document.createElement('iframe');
            frame.src = `https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&rel=0`;
            frame.title = v.title;
            frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
            frame.allowFullscreen = true;
            const holder = document.createElement('div');
            holder.className = 'yt-thumb is-playing';
            holder.append(frame);
            holder.restore = () => holder.replaceWith(play);  // used when the visitor leaves the YouTube tab
            play.replaceWith(holder);
          });
          card.append(play, title, date);
          row.append(card);
        });
        status.hidden = true;
      } catch { fail(); }
    })();

    // Currently in Session: what Dismeigh is into right now, only from things he's already filled in (no separate
    // editor): games marked "playing" (or the most recent stream's game), Currently watching, the music spotlight,
    // the next planned Garage mod and the newest ship or project upgrade on The Signal. A tile only shows with real data.
    // Loads when the section comes near the screen.
    {
      const grid = document.getElementById('session-grid');
      const tile = (cls, href, k, title, detail, external) => {
        const li = document.createElement('li'), a = document.createElement('a');
        li.className = `session-tile ${cls}`; a.href = href;
        if (external) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
        a.append(Object.assign(document.createElement('span'), { className: 'session-k', textContent: k }), Object.assign(document.createElement('b'), { textContent: title }));
        if (detail) a.append(Object.assign(document.createElement('span'), { className: 'session-d', textContent: detail }));
        li.append(a); return li;
      };
      const get = u => fetch(u).then(r => (r.ok ? r.json() : null)).catch(() => null);
      const load = async () => {
        const [games, watching, spotlight, garage, signal] = await Promise.all([get('/api/games'), get('/api/content/watching'), get('/api/content/spotlight'), get('/api/content/garage'), get('/api/signal')]);
        const out = [];
        const lib = games?.games || [], playing = lib.filter(g => g.status === 'playing');
        const recent = [...lib].filter(g => g.last && Date.now() - Date.parse(g.last) < 30 * 86400000).sort((x, y) => Date.parse(y.last) - Date.parse(x.last))[0];
        if (playing.length) out.push(tile('session-play', `/games/${playing[0].slug}/`, 'Playing', playing[0].name, playing.length > 1 ? `plus ${playing.slice(1, 3).map(g => g.name).join(' and ')}` : `${playing[0].hours} hours so far`));
        else if (recent) out.push(tile('session-play', `/games/${recent.slug}/`, 'Last on stream', recent.name, `${recent.hours} hours so far`));
        const w = (watching?.watching || []).find(x => x.status === 'watching');
        if (w) out.push(tile('session-watch', '/shelf/#watching', 'Watching', w.title, w.ep ? `Episode ${w.ep}${w.total ? ` of ${w.total}` : ''}` : w.note || ''));
        const tracks = Array.isArray(spotlight?.spotlight) ? spotlight.spotlight : spotlight?.spotlight ? [spotlight.spotlight] : [];
        if (tracks[0]?.url) out.push(tile('session-listen', tracks[0].url, 'Listening to', tracks[0].title, tracks[0].artist || '', true));
        const mic = grid.querySelector('.session-mic'); if (mic) out.push(mic);  // the static tile, kept in the middle
        const mod = (garage?.garage || []).find(m => m.status === 'planned');
        if (mod) out.push(tile('session-garage', '/garage/', 'Next on the Sojourn ST', mod.name, 'In the Garage'));
        const up = (signal?.items || []).find(i => i.cat === 'website' || i.cat === 'projects');
        if (up) out.push(tile('session-build', /^\/(?!\/)/.test(up.link || '') ? up.link : '/signal/', 'Building', up.title, 'Latest upgrade aboard'));
        grid.replaceChildren(...out);
      };
      const sec = document.getElementById('session');
      if (sec && 'IntersectionObserver' in window) { const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); load(); } }, { rootMargin: '400px 0px' }); io.observe(sec); }
      else if (sec) load();
    }

    // Gaming Clip Chaos tabs: Featured Clips (default) and YouTube. Arrow keys, Home and End move between tabs.
    // Switching away pauses the clip that was playing, or stops the YouTube player, so two never play at once.
    {
      const tabs = [...document.querySelectorAll('#highlights .cc-tab')];
      const pick = (tab, focus) => {
        for (const t of tabs) {
          const on = t === tab, panel = document.getElementById(t.getAttribute('aria-controls'));
          t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1;
          if (!on && !panel.hidden) {
            panel.querySelectorAll('video').forEach(v => { try { v.pause(); } catch {} });
            panel.querySelectorAll('.yt-thumb.is-playing').forEach(h => h.restore?.());
          }
          panel.hidden = !on;
        }
        if (focus) tab.focus();
      };
      tabs.forEach((t, i) => {
        t.addEventListener('click', () => pick(t));
        t.addEventListener('keydown', e => {
          const k = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
          if (k === undefined) return; e.preventDefault(); pick(tabs[(k + tabs.length) % tabs.length], true);
        });
      });
      // Old links to the YouTube row (#yt-latest, #youtube) open that tab
      const fromHash = () => { if (/^#(yt-latest|youtube)$/.test(location.hash) && tabs[1]) { pick(tabs[1]); document.getElementById('highlights').scrollIntoView(); } };
      addEventListener('hashchange', fromHash); fromHash();
    }

    // #10 Easter egg: up up down down left right left right B A, or tap the avatar 5 times
    const bang = document.getElementById('bang');
    let bangTimer;
    const fireBang = () => {
      window.dismeighUnlock?.('bang');
      bang.hidden = false;
      bang.classList.remove('is-firing'); void bang.offsetWidth; bang.classList.add('is-firing');
      clearTimeout(bangTimer);
      bangTimer = setTimeout(() => { bang.hidden = true; }, 2600);
    };
    bang.addEventListener('click', () => { bang.hidden = true; });
    const code = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
    let pos = 0;
    window.addEventListener('keydown', e => {
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      pos = key === code[pos] ? pos + 1 : (key === code[0] ? 1 : 0);
      if (pos === code.length) { pos = 0; fireBang(); }
    });
    let taps = [];
    document.querySelector('.avatar')?.addEventListener('click', () => {
      const now = Date.now();
      taps = taps.filter(t => now - t < 2000).concat(now);
      if (taps.length >= 5) { taps = []; fireBang(); }
    });

    // Follower milestone celebration: 3 days after a new milestone (recorded by a GitHub Action).
    // Preview with ?milestone=200
    (async () => {
      let hit = null;
      try {
        const preview = new URLSearchParams(location.search).get('milestone');
        if (preview) hit = { milestone: Number(preview), fresh: true };
      } catch {}
      if (!hit) {
        try {
          const r = await fetch('/milestones.json', { cache: 'no-store' });
          if (!r.ok) return;
          const dated = (await r.json()).achieved.filter(a => a.date);
          const latest = dated.at(-1);
          if (!latest) return;
          const todayET = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
          const days = (Date.parse(todayET) - Date.parse(latest.date)) / 86400000;
          hit = { milestone: latest.milestone, fresh: days >= 0 && days < 3 };
        } catch { return; }
      }
      if (!hit?.fresh || !Number.isFinite(hit.milestone)) return;
      document.getElementById('milestone-number').textContent = hit.milestone.toLocaleString();
      document.getElementById('milestone-bar').hidden = false;
      const stamp = document.getElementById('follow-goal-stamp');
      stamp.textContent = `${hit.milestone.toLocaleString()} reached!`;
      stamp.hidden = false;
      let seen = false;
      try { seen = sessionStorage.getItem(`dismeigh-milestone-${hit.milestone}`) === '1'; sessionStorage.setItem(`dismeigh-milestone-${hit.milestone}`, '1'); } catch {}
      if (seen || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const burst = document.createElement('div');
      burst.className = 'milestone-burst';
      burst.setAttribute('aria-hidden', 'true');
      const colors = ['#e3a92b', '#b73b2c', '#3f8f8c', '#efe6d2'];
      for (let i = 0; i < (innerWidth < 600 ? 40 : 70); i++) {
        const piece = document.createElement('i');
        piece.style.cssText = `left:${Math.random() * 100}%;background:${colors[i % 4]};animation-delay:${Math.random() * 1.2}s;` +
          `animation-duration:${2.6 + Math.random() * 2}s;--drift:${(Math.random() * 160 - 80).toFixed(0)}px;--spin:${(Math.random() * 900 - 450).toFixed(0)}deg`;
        burst.append(piece);
      }
      document.body.append(burst);
      setTimeout(() => burst.remove(), 6000);
      window.dismeighBuzz?.([60, 80, 60, 80, 200]);
    })();

    // Special event callout (from events.json). Preview with ?event=upcoming | live | ended
    (async () => {
      const box = document.getElementById('event-callout');
      let ev = null;
      const pv = new URLSearchParams(location.search).get('event');
      if (pv) {
        const H = 3600000, now = Date.now();
        const start = pv === 'upcoming' ? now + 50 * H : pv === 'live' ? now - 5 * H : now - 30 * H;
        ev = { title: '24-Hour Subathon', start: new Date(start).toISOString(), end: new Date(start + 24 * H).toISOString() };
      } else {
        try { const r = await fetch('/api/content/events', { cache: 'no-store' }); if (r.ok) ev = (await r.json()).event; } catch {}
      }
      const start = Date.parse(ev?.start), end = Date.parse(ev?.end);
      if (!ev?.title || isNaN(start) || isNaN(end)) return;
      const render = () => {
        const now = Date.now();
        if (now < start - 7 * 86400000 || now > end + 3 * 86400000) { box.hidden = true; return; }
        const phase = now < start ? 'upcoming' : now < end ? 'live' : 'ended';
        box.dataset.phase = phase;
        document.getElementById('ec-badge').textContent = phase === 'upcoming' ? 'Coming up' : phase === 'live' ? 'Live now' : 'That’s a wrap';
        document.getElementById('ec-title').textContent = ev.title;
        const left = Math.max(0, (phase === 'upcoming' ? start : end) - now);
        const d = Math.floor(left / 86400000), h = Math.floor(left % 86400000 / 3600000), m = Math.floor(left % 3600000 / 60000);
        const span = d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
        document.getElementById('ec-when').textContent = phase === 'upcoming' ? `Starts in ${span}` : phase === 'live' ? `${span} left on the clock` : 'Thanks for hanging out';
        box.hidden = false;
      };
      render();
      setInterval(render, 30000);
    })();

    // Clips swapped in the dashboard (Clip manager) replace the built-in file and poster in their spot
    fetch('/api/clipslots').then(r => (r.ok ? r.json() : null)).then(d => {
      for (const c of d?.slots || []) {
        const v = document.querySelectorAll('.clip-panel video')[c.slot - 1], src = v?.querySelector('source');
        if (!v || !src || !/^\/api\/clipfile\?slot=\d+&v=\d+$/.test(c.src)) continue;
        src.src = c.src; src.removeAttribute('type');
        const poster = /^\/api\/clipfile\?slot=\d+&poster=1&v=\d+$/.test(c.poster || '') ? c.poster : '';
        if (v.hasAttribute('data-poster')) v.dataset.poster = poster; else v.poster = poster;
        const was = !v.paused; v.load(); if (was) v.play().catch(() => {});  // re-pick the source (no download until it plays)
      }
    }).catch(() => {});

    // Clip posters load only when the clips get close to the screen
    {
      const vids = document.querySelectorAll('video[data-poster]');
      const show = v => { v.poster = v.dataset.poster; v.removeAttribute('data-poster'); };
      if ('IntersectionObserver' in window) {
        const io = new IntersectionObserver(entries => entries.forEach(e => { if (e.isIntersecting) { show(e.target); io.unobserve(e.target); } }), { rootMargin: '600px 0px' });
        vids.forEach(v => io.observe(v));
      } else vids.forEach(show);
    }

    // Pinned clip (from pinned.json). Preview with ?pinned=demo
    (async () => {
      const box = document.getElementById('pinned-clip');
      if (!box) return;
      let pin = null;
      if (new URLSearchParams(location.search).get('pinned') === 'demo') {
        pin = { url: 'https://clips.twitch.tv/DemoClipSlug', by: 'ChatLegend', title: 'The scream heard round the Discord', reason: 'Jump scare bounty winner',
          until: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10) };
      } else {
        try { const r = await fetch('/api/content/pinned', { cache: 'no-store' }); if (r.ok) pin = (await r.json()).pinned; } catch {}
      }
      if (!pin || !pin.url) return;
      if (pin.until) { const end = Date.parse(`${pin.until}T23:59:59-05:00`); if (!isNaN(end) && Date.now() > end) return; }
      let u; try { u = new URL(pin.url); } catch { return; }
      const parents = ['www.denizen-dismeigh.com', 'denizen-dismeigh.com', location.hostname].filter((h, i, a) => h && a.indexOf(h) === i).map(h => `parent=${encodeURIComponent(h)}`).join('&');
      let embed = '', tall = false;
      const host = u.hostname.replace(/^www\./, '');
      const twitchSlug = host === 'clips.twitch.tv' ? u.pathname.split('/').filter(Boolean)[0] : ((host === 'twitch.tv' || host.endsWith('.twitch.tv')) && u.pathname.includes('/clip/')) ? u.pathname.split('/clip/')[1].split('/')[0] : '';
      if (twitchSlug) embed = `https://clips.twitch.tv/embed?clip=${encodeURIComponent(twitchSlug)}&${parents}&autoplay=true`;
      else if (host === 'youtu.be') embed = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(u.pathname.slice(1))}?autoplay=1&rel=0`;
      else if (host === 'youtube.com' || host.endsWith('.youtube.com')) { const id = u.searchParams.get('v') || u.pathname.split('/shorts/')[1]; if (id) { embed = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id.split('/')[0])}?autoplay=1&rel=0`; tall = u.pathname.includes('/shorts/'); } }
      else if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) { const id = (u.pathname.match(/video\/(\d+)/) || [])[1]; if (id) { embed = `https://www.tiktok.com/embed/v2/${id}`; tall = true; } }
      const player = document.getElementById('pinned-player');
      if (tall) player.classList.add('is-tall');
      const btn = document.createElement(embed ? 'button' : 'a');
      btn.className = 'pinned-play';
      if (embed) { btn.type = 'button'; btn.setAttribute('aria-label', `Play the pinned clip${pin.title ? `: ${pin.title}` : ''}`); }
      else { btn.href = pin.url; btn.target = '_blank'; btn.rel = 'noopener noreferrer'; }
      btn.innerHTML = '<b aria-hidden="true">&#9654;</b><span></span>';
      btn.querySelector('span').textContent = embed ? 'Play clip' : 'Watch the clip';
      if (embed) btn.addEventListener('click', () => {
        const f = document.createElement('iframe');
        f.src = embed; f.title = pin.title || 'Pinned clip'; f.allow = 'autoplay; fullscreen; encrypted-media; picture-in-picture'; f.allowFullscreen = true;
        player.replaceChildren(f);
      });
      player.replaceChildren(btn);
      document.getElementById('pinned-title').textContent = pin.title || 'Pinned clip';
      document.getElementById('pinned-by').textContent = pin.by || 'a viewer';
      if (pin.reason) document.getElementById('pinned-reason').textContent = pin.reason;
      if (pin.until) document.getElementById('pinned-until').textContent = `Pinned until ${new Date(`${pin.until}T12:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}`;
      box.hidden = false;
    })();

    // Seasonal touches: intro line and a light falling effect
    const season = document.documentElement.dataset.season;
    const SEASONS = {
      newyear:      { line: 'New year, new session', fx: { shape: 'confetti', colors: ['#e3a92b', '#b73b2c', '#3f8f8c', '#efe6d2'] } },
      mlk:          { line: "Honoring Dr. King's legacy" },
      valentines:   { line: "Valentine's session", fx: { shape: 'heart', colors: ['#f28ab2', '#b73b2c', '#efe6d2'] } },
      presidents:   { line: "Happy Presidents' Day" },
      stpatricks:   { line: 'Lucky session', fx: { shape: 'clover', colors: ['#5fbf6a', '#1f6633', '#9bd88f'] } },
      easter:       { line: 'Happy Easter', fx: { shape: 'egg', colors: ['#f7b3c9', '#b3d9f7', '#c9f0b3', '#f7e7a3', '#d9b3f7'] } },
      mothers:      { line: "Happy Mother's Day", fx: { shape: 'petal', colors: ['#f28ab2', '#f7c6d9', '#efe6d2'] } },
      memorial:     { line: 'Remembering those who gave all' },
      fathers:      { line: "Happy Father's Day" },
      juneteenth:   { line: 'Celebrating Juneteenth' },
      july4:        { line: 'Fourth of July session', fx: { shape: 'star', colors: ['#b73b2c', '#efe6d2', '#7fb3e8'] } },
      labor:        { line: 'Happy Labor Day' },
      spooky:       { line: 'Spooky session' },
      veterans:     { line: 'Thank you, veterans' },
      thanksgiving: { line: 'Thanksgiving session', fx: { shape: 'leaf', colors: ['#e8762b', '#b73b2c', '#e3a92b', '#8a4b2a'] } },
      holiday:      { line: 'Holiday session', fx: { shape: 'flake', colors: ['#efe6d2'] } },
      birthday:     { line: 'Birthday session', fx: { shape: 'confetti', colors: ['#e3a92b', '#b73b2c', '#3f8f8c', '#efe6d2'] } },
      anniversary:  { line: (() => { const n = Number(document.documentElement.dataset.streamYears || 1); return `Twitch anniversary: year ${n}`; })(),
                      fx: { shape: 'confetti', colors: ['#e3a92b', '#efe6d2', '#b73b2c'] } },
    };
    const current = SEASONS[season];
    if (current) document.querySelector('#title-intro .sub').textContent = current.line;
    else if (document.documentElement.hasAttribute('data-latenight')) document.querySelector('#title-intro .sub').textContent = 'Late night session';
    // Falling effects for each look live in app.js, so the Garage and Work pages get them too

    // Secret 3: tap the Wanted poster 3 times to claim the bounty
    const poster = document.querySelector('.wanted-poster');
    let taps3 = [];
    poster?.addEventListener('click', () => {
      const now = Date.now();
      taps3 = taps3.filter(t => now - t < 1500).concat(now);
      if (taps3.length >= 3) {
        taps3 = [];
        poster.classList.add('is-claimed');
        setTimeout(() => poster.classList.remove('is-claimed'), 2600);
        window.dismeighUnlock?.('bounty');
      }
    });

    // #10 Title-card intro: shown once per visit (started at the top of the page); click, tap or any key skips it
    const intro = document.getElementById('title-intro');
    const hideIntro = () => { intro.hidden = true; delete intro.dataset.playing; };
    intro.addEventListener('click', hideIntro);
    intro.addEventListener('animationend', e => { if (e.target === intro) hideIntro(); });
    window.addEventListener('keydown', e => { if (intro.dataset.playing) hideIntro(); });
    if (!intro.dataset.playing) hideIntro();

  }
  

  // More aboard: this week's Bounty Run leader on the arcade card
  fetch('/api/arcade/scores?game=bounty').then(r => r.ok ? r.json() : null).then(d => {
    const top = (d && (d.week || [])[0]) || (d && (d.all || [])[0]); if (!top) return;
    const el = document.getElementById('teaser-leader'), week = !!(d.week || [])[0];
    el.textContent = `${week ? 'This week\u2019s leader' : 'All-time best'}: ${top.name} \u00b7 ${Number(top.score).toLocaleString('en-US')}`; el.hidden = false;
  }).catch(() => {});
  

  // Clip captions (typed in the dashboard: Content, Clip captions) become a CC track on each clip
  (() => {
    const vids = [...document.querySelectorAll('.clip-panel video')];
    if (!vids.length) return;
    const ts = t => { const m = String(t).match(/^(?:(\d{1,2}):)?(\d{1,2}(?:\.\d{1,3})?)$/); const s = m ? Number(m[1] || 0) * 60 + Number(m[2]) : 0; const mm = Math.floor(s / 60), ss = (s - mm * 60).toFixed(3).padStart(6, '0'); return `00:${String(mm).padStart(2, '0')}:${ss}`; };
    const clean = t => String(t).replace(/--!?>/g, '->').replace(/[<>&]/g, '');
    fetch('/api/content/captions').then(r => (r.ok ? r.json() : null)).then(d => {
      const list = d?.captions || [];
      vids.forEach((v, i) => {
        const cues = list.filter(c => c.clip === String(i + 1)).sort((a, b) => a.start.localeCompare(b.start, undefined, { numeric: true }));
        if (!cues.length) return;
        const vtt = 'WEBVTT\n\n' + cues.map(c => `${ts(c.start)} --> ${ts(c.end)}\n${clean(c.text)}\n`).join('\n');
        const track = document.createElement('track');
        Object.assign(track, { kind: 'captions', srclang: 'en', label: 'English', default: true, src: URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' })) });
        v.append(track);
      });
    }).catch(() => {});
  })();
  

  // Death counter (Streams tab in the dashboard): shows while a run is going and "show on home page" is on
  (() => {
    const row = document.getElementById('death-row'); if (!row) return;
    let last = null;
    const check = () => fetch('/api/deaths').then(r => r.ok ? r.json() : null).then(d => {
      row.hidden = !(d && d.home); if (row.hidden) return;
      document.getElementById('death-count').textContent = Number(d.count).toLocaleString('en-US');
      document.getElementById('death-game').textContent = d.game;
      if (last !== null && d.count > last) { row.classList.remove('is-hit'); void row.offsetWidth; row.classList.add('is-hit'); }
      last = d.count;
    }).catch(() => {});
    check(); setInterval(() => { if (!document.hidden) check(); }, 30000);
  })();
  

  // Clip reactions: tap 😂 🔥 💀 under the clip that's showing (tap again to take it back). Counts only.
  (() => {
    const box = document.getElementById('clip-reacts'), panels = [...document.querySelectorAll('.clip-panel')];
    if (!box || !panels.length) return;
    const btns = [...box.querySelectorAll('.clip-react')];
    let state = null, busy = false;
    const active = () => Math.max(0, panels.findIndex(p => p.classList.contains('is-active'))) + 1;
    function draw() {
      if (!state) return;
      const n = active(), c = state.counts[n] || {};
      btns.forEach(b => { const k = b.dataset.kind; b.querySelector('b').textContent = (c[k] || 0).toLocaleString('en-US'); b.setAttribute('aria-pressed', String(state.mine.includes(`${n}:${k}`))); });
    }
    new MutationObserver(draw).observe(document.getElementById('clip-count'), { childList: true, characterData: true, subtree: true });
    box.addEventListener('click', async e => {
      const b = e.target.closest('.clip-react'); if (!b || !state || busy) return;
      const n = active(), k = b.dataset.kind, key = `${n}:${k}`, on = !state.mine.includes(key);
      busy = true;
      // Show it right away, then sync with the real numbers
      state.mine = on ? [...state.mine, key] : state.mine.filter(x => x !== key);
      state.counts[n][k] = Math.max(0, (state.counts[n][k] || 0) + (on ? 1 : -1)); draw();
      if (on) { b.classList.remove('is-pop'); void b.offsetWidth; b.classList.add('is-pop'); }
      try {
        const r = await fetch('/api/clipreact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clip: n, kind: k }) });
        const d = await r.json(); if (r.ok && d.counts) state = { counts: d.counts, mine: d.mine };
      } catch {}
      busy = false; draw();
    });
    fetch('/api/clipreact', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(d => { if (!d || !d.counts) return; state = d; box.hidden = false; draw(); }).catch(() => {});
  })();
  

  // Pluto approved: his paw stamp (and what he thinks) next to "Now playing" while a stamped clip is up
  (() => {
    const stamp = document.getElementById('clip-pluto'), count = document.getElementById('clip-count'), panels = [...document.querySelectorAll('.clip-panel')];
    if (!stamp || !count || !panels.length) return;
    let picks = [];
    const paw = '<svg viewBox="0 0 8 7" width="16" height="14" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="M1 0h2v2H1zM5 0h2v2H5zM0 2h2v2H0zM6 2h2v2H6zM2 3h4v4H2z"/></svg>';
    const draw = () => {
      const n = Math.max(0, panels.findIndex(p => p.classList.contains('is-active'))) + 1, p = picks.find(x => x.clip === n);
      stamp.hidden = !p; if (!p) return;
      stamp.innerHTML = `${paw}<b>Pluto approved</b>`; if (p.note) { const q = document.createElement('span'); q.className = 'pluto-note'; q.textContent = `\u201c${p.note}\u201d`; stamp.append(q); }
    };
    new MutationObserver(draw).observe(count, { childList: true, characterData: true, subtree: true });
    fetch('/api/content/approved').then(r => (r.ok ? r.json() : null)).then(d => { picks = (d?.approved || []).filter(x => x && Number.isInteger(x.clip)); draw(); }).catch(() => {});
  })();

  // Clip of the Month: vote for the clip that's showing; last month's winner gets a badge
  (() => {
    const box = document.getElementById('clip-vote'), btn = document.getElementById('clip-vote-btn'), msg = document.getElementById('clip-vote-msg'), badge = document.getElementById('clip-winner');
    const panels = [...document.querySelectorAll('.clip-panel')];
    if (!box || !panels.length) return;
    let state = null;
    const active = () => Math.max(0, panels.findIndex(p => p.classList.contains('is-active'))) + 1;
    const monthName = k => new Date(k + '-15T12:00:00').toLocaleDateString('en-US', { month: 'long' });
    function draw() {
      if (!state) return;
      const n = active(), mine = state.mine === n;
      btn.setAttribute('aria-pressed', String(mine));
      btn.textContent = mine ? 'Your Clip of the Month pick' : state.mine ? 'Switch my vote to this clip' : 'Vote for Clip of the Month';
      msg.textContent = state.mine && !mine ? `You voted for clip ${state.mine}.` : '';
      const w = state.winner && state.winner.clip === n;
      badge.hidden = !w; if (w) badge.textContent = `★ ${monthName(state.winner.month)}’s Clip of the Month`;
    }
    new MutationObserver(draw).observe(document.getElementById('clip-count'), { childList: true, characterData: true, subtree: true });
    btn.addEventListener('click', async () => {
      const n = active(); if (state.mine === n) return;
      btn.disabled = true;
      try {
        const r = await fetch('/api/clipvote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clip: n }) });
        const d = await r.json();
        if (r.ok) { state.mine = d.mine; draw(); msg.textContent = 'Vote counted. The winner is crowned when the month ends.'; } else msg.textContent = d.error || 'Couldn’t count that vote.';
      } catch { msg.textContent = 'Couldn’t count that vote.'; }
      btn.disabled = false;
    });
    fetch('/api/clipvote', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(d => { if (!d || !d.month) return; state = d; box.hidden = false; draw(); }).catch(() => {});
  })();
  

  // Discord crew counter (from Discord's public invite numbers, via /api/discord)
  fetch('/api/discord').then(r => r.ok ? r.json() : null).then(d => {
    if (!d || d.online == null) return;
    document.getElementById('discord-online').textContent = `${d.online.toLocaleString('en-US')} online`;
    document.getElementById('discord-members').textContent = d.members ? `of ${d.members.toLocaleString('en-US')} in the Discord` : 'in the Discord';
    document.getElementById('discord-card').hidden = false;
  }).catch(() => {});
  // "On the ship's speakers": rotates through every track Dismeigh added (the artist link first, or a random one, then the next every
  // 20 seconds until someone taps play, points at it or uses the arrows). The outside player only loads on play;
  // skipping while one is playing starts the next track.
  fetch('/api/content/spotlight').then(r => r.ok ? r.json() : null).then(d => {
    const raw = d && d.spotlight, $ = id => document.getElementById(id);
    const tracks = (Array.isArray(raw) ? raw : raw ? [raw] : []).map(t => {
      let u; try { u = new URL(t.url); } catch { return null; }
      if (u.protocol !== 'https:') return null;
      const host = u.hostname.replace(/^www\./, '');
      let embed = '', kind = 'track';
      if (/(^|\.)youtube\.com$|^youtu\.be$/.test(host)) { const id = host === 'youtu.be' ? u.pathname.slice(1) : (u.searchParams.get('v') || u.pathname.split('/').pop()); if (/^[\w-]{11}$/.test(id)) embed = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1`; }
      else if (host === 'open.spotify.com') { const m = u.pathname.match(/^\/(?:intl-[a-z-]+\/)?(track|album|playlist|artist)\/([A-Za-z0-9]{10,40})/); if (m) { embed = `https://open.spotify.com/embed/${m[1]}/${m[2]}`; kind = m[1]; } }
      else if (host === 'soundcloud.com') embed = `https://w.soundcloud.com/player/?url=${encodeURIComponent(u.href)}&auto_play=true&color=%23e3a92b`;
      return { ...t, u, host, embed, kind, site: host.includes('spotify') ? 'Spotify' : host.includes('soundcloud') ? 'SoundCloud' : 'YouTube' };
    }).filter(Boolean);
    if (!tracks.length) return;
    // Start on the Spotify artist link if there is one (it plays through all of the songs); otherwise a random track
    const home = tracks.findIndex(t => t.kind === 'artist');
    let at = home >= 0 ? home : Math.floor(Math.random() * tracks.length), playing = false, held = false;
    const show = () => {
      const t = tracks[at];
      $('spotlight-title').textContent = t.title; $('spotlight-artist').textContent = t.artist || 'Xssy';
      $('spotlight-note').textContent = t.note || ''; $('spotlight-note').hidden = !t.note;
      $('spotlight-host').textContent = t.site; $('spotlight-open').href = t.u.href;
      $('spotlight-play').hidden = !t.embed || playing;
      $('spotlight-play').setAttribute('aria-label', `Play ${t.title} here`);
      $('spotlight-count').textContent = `${at + 1} of ${tracks.length}`;
    };
    const play = () => {
      const t = tracks[at]; if (!t.embed) { playing = false; $('spotlight-player').replaceChildren(); $('spotlight-player').hidden = true; show(); return; }
      const f = document.createElement('iframe');
      f.src = t.embed; f.title = `${t.title} by ${t.artist || 'Xssy'}`; f.allow = 'autoplay; encrypted-media'; f.loading = 'lazy'; f.referrerPolicy = 'strict-origin-when-cross-origin';
      f.height = t.host.includes('spotify') ? (t.kind === 'track' ? 152 : 352) : t.host.includes('soundcloud') ? 166 : 200;
      $('spotlight-player').replaceChildren(f); $('spotlight-player').hidden = false; playing = true; $('spotlight-play').hidden = true;
    };
    const go = step => { at = (at + step + tracks.length) % tracks.length; show(); if (playing) play(); };
    $('spotlight-play').addEventListener('click', play);
    if (tracks.length > 1) {
      $('spotlight-skip').hidden = false;
      $('spotlight-prev').addEventListener('click', () => { held = true; go(-1); });
      $('spotlight-next').addEventListener('click', () => { held = true; go(1); });
      const card = $('spotlight');
      card.addEventListener('pointerenter', () => { held = true; }); card.addEventListener('focusin', () => { held = true; });
      card.addEventListener('pointerleave', () => { if (!playing) held = false; });
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) setInterval(() => { if (!playing && !held && !document.hidden) go(1); }, 20000);
    }
    show();
    $('spotlight').hidden = false;
  }).catch(() => {});
  

  // Reminders: calendar links, go-live alerts and game-night pings live behind one "Get reminders" button
  (() => {
    const btn = document.getElementById('remind-btn'), panel = document.getElementById('remind-panel');
    if (!btn || !panel) return;
    const set = open => { panel.hidden = !open; btn.setAttribute('aria-expanded', String(open)); };
    btn.addEventListener('click', () => set(panel.hidden));
    // links straight to the reminders open them (also from Ship Configuration's "Set up alerts", even on this page)
    const fromHash = () => { if (/^#(remind|golive|calendar)/.test(location.hash)) { set(true); requestAnimationFrame(() => (document.getElementById(location.hash.slice(1)) || btn).scrollIntoView({ block: 'center' })); } };
    addEventListener('hashchange', fromHash); fromHash();
  })();

  // Go-live alerts for viewers: a notification on this phone or computer when the stream starts (lib/golive.js)
  (() => {
    const box = document.getElementById('golive'), btn = document.getElementById('golive-btn'), label = document.getElementById('golive-label'), note = document.getElementById('golive-note');
    if (!box) return;
    const ios = /iP(hone|ad|od)/.test(navigator.userAgent), installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    const can = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    box.hidden = false;
    if (!can) {
      btn.hidden = true;
      note.textContent = ios && !installed ? 'On iPhone: tap Share, then “Add to Home Screen.” Open the site from your Home Screen and this button shows up.' : 'This browser can’t do notifications. Follow on Twitch to get live alerts there.';
      return;
    }
    // Extra topics (game nights, big news): picked here, saved with the subscription
    const topicsBox = document.getElementById('golive-topics'), boxes = [...topicsBox.querySelectorAll('input')];
    let saved = []; try { saved = JSON.parse(localStorage.getItem('dm-golive-topics') || '[]') || []; } catch {}
    boxes.forEach(b => { b.checked = saved.includes(b.value); });
    topicsBox.hidden = false;
    const topics = () => boxes.filter(b => b.checked).map(b => b.value);
    topicsBox.addEventListener('change', async () => {
      try { localStorage.setItem('dm-golive-topics', JSON.stringify(topics())); } catch {}
      if (btn.getAttribute('aria-pressed') !== 'true') { note.textContent = 'Saved. Tap the bell to turn alerts on.'; return; }
      try {
        const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); if (!sub) return;
        const r = await fetch('/api/notify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sub: sub.toJSON(), topics: topics() }) });
        note.textContent = r.ok ? 'Updated what you get pinged for.' : 'Couldn\u2019t update that. Try again.';
      } catch { note.textContent = 'Couldn\u2019t update that. Try again.'; }
    });
    const b64 = s => { const p = '='.repeat((4 - (s.length % 4)) % 4); const r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, c => c.charCodeAt(0)); };
    const set = on => { btn.setAttribute('aria-pressed', String(on)); label.textContent = on ? 'You’ll get a heads-up when I go live (tap to stop)' : 'Notify me when Dismeigh goes live'; };
    navigator.serviceWorker.ready.then(reg => reg.pushManager.getSubscription()).then(sub => set(!!sub && localStorage.getItem('dm-golive') === '1')).catch(() => {});
    note.textContent = 'One notification when the stream starts, plus anything you tick below. No account, no email. Turn it off here any time.';
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        const reg = await navigator.serviceWorker.ready;
        let sub = await reg.pushManager.getSubscription();
        if (btn.getAttribute('aria-pressed') === 'true') {
          if (sub) await fetch('/api/notify', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }) });
          try { localStorage.removeItem('dm-golive'); } catch {}
          set(false); note.textContent = 'Okay, no more live alerts on this device.';
        } else {
          if (await Notification.requestPermission() !== 'granted') { note.textContent = 'Notifications are blocked for this site. Allow them in your browser settings, then try again.'; return; }
          if (!sub) { const { key } = await (await fetch('/api/notify')).json(); sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) }); }
          const r = await fetch('/api/notify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sub: sub.toJSON(), topics: topics() }) });
          if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || '');
          try { localStorage.setItem('dm-golive', '1'); } catch {}
          window.dmCard?.('alerts');
          set(true); note.textContent = 'You’re on the list. See you on stream!';
        }
      } catch (e) { note.textContent = e.message || 'Couldn’t set that up. Try again in a bit.'; }
      finally { btn.disabled = false; }
    });
  })();
  

  // Theater mode for the home clips: dims the page and plays the clip big, with captions. Arrows, swipes or arrow keys change clips.
  (() => {
    const open = document.getElementById('clip-theater-btn');
    const panels = [...document.querySelectorAll('.clip-panel')], dots = [...document.querySelectorAll('.clip-dot')];
    if (!open || !panels.length || typeof HTMLDialogElement === 'undefined') { if (open) open.hidden = true; return; }
    const dlg = document.createElement('dialog'); dlg.className = 'theater'; dlg.setAttribute('aria-label', 'Theater mode');
    dlg.innerHTML = `<button type="button" class="theater-x" aria-label="Close theater mode">&times;</button>
      <div class="theater-stage"><video class="theater-video" controls playsinline preload="auto"></video></div>
      <div class="theater-bar">
        <button type="button" class="theater-nav" data-step="-1" aria-label="Previous clip">&lsaquo;</button>
        <div class="theater-info"><p class="theater-count" aria-live="polite"></p><div class="theater-dots" aria-hidden="true">${panels.map(() => '<i></i>').join('')}</div></div>
        <button type="button" class="theater-nav" data-step="1" aria-label="Next clip">&rsaquo;</button>
      </div>
      <p class="theater-hint">Swipe or use the arrow keys · Esc to close</p>`;
    document.body.append(dlg);
    const video = dlg.querySelector('video'), count = dlg.querySelector('.theater-count'), marks = [...dlg.querySelectorAll('.theater-dots i')];
    let i = 0;
    const current = () => Math.max(0, panels.findIndex(p => p.classList.contains('is-active')));
    function load(n) {
      i = (n + panels.length) % panels.length;
      const src = panels[i].querySelector('video');
      video.replaceChildren(...[...src.querySelectorAll('source, track')].map(el => el.cloneNode(true)));
      video.poster = src.dataset.poster || src.poster || '';
      video.setAttribute('aria-label', src.getAttribute('aria-label') || `Clip ${i + 1}`);
      video.load(); video.play().catch(() => {});
      count.textContent = `Clip ${i + 1} of ${panels.length}`;
      marks.forEach((m, k) => m.classList.toggle('on', k === i));
      // keep captions showing when there are any
      video.addEventListener('loadedmetadata', () => { for (const t of video.textTracks) t.mode = 'showing'; }, { once: true });
    }
    open.addEventListener('click', () => {
      document.querySelectorAll('.clip-panel video').forEach(v => v.pause());
      dlg.showModal(); load(current());
      dlg.querySelector('.theater-x').focus();
    });
    const close = () => dlg.close();
    dlg.querySelector('.theater-x').addEventListener('click', close);
    dlg.addEventListener('close', () => { video.pause(); video.removeAttribute('src'); video.replaceChildren(); video.load(); dots[i]?.click(); open.focus(); });
    dlg.addEventListener('click', e => { if (e.target === dlg) close(); const s = e.target.closest('[data-step]'); if (s) load(i + Number(s.dataset.step)); });
    dlg.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight') { e.preventDefault(); load(i + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); load(i - 1); }
    });
    video.addEventListener('ended', () => load(i + 1));
    let sx = null, sy = null;
    dlg.addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    dlg.addEventListener('touchend', e => {
      if (sx == null) return; const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) load(i + (dx < 0 ? 1 : -1)); sx = null;
    }, { passive: true });
  })();
  

  // Crew game nights: claim a spot (names stay private), give it back, or add it to your calendar
  (function () {
    const box = document.getElementById('gnights'); if (!box) return;
    const list = document.getElementById('gnights-list'), form = document.getElementById('gnights-form'), msg = document.getElementById('gnights-msg');
    const nameIn = document.getElementById('gn-name');
    const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    let nights = [], picked = null, shownAt = 0;
    const when = ms => new Date(ms).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    let hall = [];
    function draw() {
      box.hidden = !nights.length;  // only when a game night is scheduled; the full Hall of Fame lives on /crew/
      list.hidden = !nights.length;
      document.getElementById('gnights-intro').hidden = !nights.length;
      list.innerHTML = nights.map((n, i) => {
        const btns = n.mine ? `<span class="gnight-in">You&rsquo;re in!</span> <button type="button" class="subscribe-btn" data-gn-cal="${i}">Add to calendar</button> <button type="button" class="game-skip" data-gn-drop="${i}">Give up my spot</button>`
          : n.waitPlace ? `<span class="gnight-in">You&rsquo;re #${n.waitPlace} on the waitlist.</span> <button type="button" class="game-skip" data-gn-drop="${i}">Leave the waitlist</button>`
          : !n.open ? '<span class="gnight-closed">Sign-ups closed</span>'
          : n.left ? `<button type="button" class="subscribe-btn" data-gn-claim="${i}">Claim a spot</button>`
          : n.waitOpen ? `<button type="button" class="subscribe-btn" data-gn-claim="${i}">Join the waitlist</button>` : '';
        return `<li class="gnight${n.mine ? ' is-mine' : ''}">
        <p class="gnight-when">${esc(when(n.at))}</p>
        <p class="gnight-title"><b>${esc(n.game)}</b>${n.title && n.title !== 'Crew game night' ? ` &middot; ${esc(n.title)}` : ''}</p>
        ${n.note ? `<p class="gnight-note">${esc(n.note)}</p>` : ''}
        <p class="gnight-left">${n.left ? `${n.left} of ${n.slots} spot${n.slots === 1 ? '' : 's'} left` : `Full${n.waiting ? ` &middot; ${n.waiting} waiting` : ''}`}</p>
        ${n.waitPlace ? '<p class="gnight-note">If someone drops out, you move up on your own. Check back here, or watch for Dismeigh on Discord.</p>' : ''}
        <div class="gnight-btns">${btns}</div></li>`;
      }).join('');
      const hf = document.getElementById('gnights-hall');
      hf.hidden = !hall.length || !nights.length;
      document.getElementById('gnights-hall-list').innerHTML = hall.slice(0, 2).map(h => `<li><span class="gnight-when">${esc(new Date(h.at).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }))} &middot; ${esc(h.game)}</span>
        ${h.winner ? `<b>&#127942; ${esc(h.winner)}</b>` : ''}${h.moment ? `<span class="gnight-moment">&ldquo;${esc(h.moment)}&rdquo;</span>` : ''}</li>`).join('');
    }
    let loaded = false;
    const load = () => window.dmGet('/api/gamenights', { cache: 'no-store', fresh: loaded }).then(d => { loaded = true; if (d) { nights = d.nights || []; hall = d.hall || []; draw(); } }).catch(() => {});
    async function send(method, body) {
      msg.textContent = '';
      try {
        const r = await fetch('/api/gamenights', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) { window.dmFormMsg ? window.dmFormMsg(msg, d.error || 'That didn’t go through. Try again.', false) : (msg.textContent = d.error || 'That didn’t go through. Try again.'); return false; }
        nights = d.nights || nights; draw(); return true;
      } catch { window.dmFormMsg ? window.dmFormMsg(msg, 'No connection. Try again in a moment.', false) : (msg.textContent = 'No connection. Try again in a moment.'); return false; }
    }
    function calendar(n) {
      const t = ms => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
      const e = s => String(s).replace(/\\/g, '\\\\').replace(/[;,]/g, m => '\\' + m).replace(/\r?\n/g, ' ');
      const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Dismeigh//Game night//EN', 'BEGIN:VEVENT', `UID:dismeigh-gamenight-${n.id}@denizen-dismeigh.com`, `DTSTAMP:${t(Date.now())}`,
        `DTSTART:${t(n.at)}`, `DTEND:${t(n.at + n.minutes * 60000)}`, `SUMMARY:${e(`Game night with Dismeigh: ${n.game}`)}`, `DESCRIPTION:${e(n.note || 'Crew game night')}`, 'URL:https://www.denizen-dismeigh.com/#schedule',
        'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', 'DESCRIPTION:Game night starts in 30 minutes', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.download = 'dismeigh-game-night.ics';
      document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    }
    list.addEventListener('click', async ev => {
      const c = ev.target.closest('[data-gn-claim]'), d = ev.target.closest('[data-gn-drop]'), k = ev.target.closest('[data-gn-cal]');
      if (c) { picked = nights[Number(c.dataset.gnClaim)]; form.hidden = false; shownAt = Date.now(); nameIn.value = localStorage.getItem('dismeigh-gn-name') || ''; nameIn.focus(); msg.textContent = picked.left ? `Claiming a spot for ${picked.game}.` : `Joining the waitlist for ${picked.game}.`; }
      if (d && confirmDrop(d)) { const n = nights[Number(d.dataset.gnDrop)]; if (await send('DELETE', { id: n.id })) msg.textContent = n.mine ? 'Spot given back. Thanks for freeing it up!' : 'You left the waitlist.'; }
      if (k) calendar(nights[Number(k.dataset.gnCal)]);
    });
    // Two taps to give a spot back, so a stray tap doesn't lose it
    function confirmDrop(b) { if (b.dataset.sure) return true; const was = b.textContent; b.dataset.sure = '1'; b.textContent = 'Tap again to confirm'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = was; } }, 4000); return false; }
    document.getElementById('gn-cancel').addEventListener('click', () => { form.hidden = true; picked = null; msg.textContent = ''; });
    form.addEventListener('submit', async ev => {
      ev.preventDefault(); if (!picked) return;
      const name = nameIn.value.trim();
      try { localStorage.setItem('dismeigh-gn-name', name); } catch {}
      if (await send('POST', { id: picked.id, name, website: document.getElementById('gn-website').value, elapsed: Date.now() - shownAt })) {
        form.hidden = true; window.dmFormMsg ? window.dmFormMsg(msg, `You’re in for ${picked.game}! Add it to your calendar so you don’t miss it.`, true) : (msg.textContent = `You’re in for ${picked.game}!`); picked = null;
      }
    });
    load();
  })();


  // "Since you were last here": for returning visitors, what changed since their last visit (answers, game nights,
  // notice board posts, Ship's Log entries, videos). The last-visit time stays on this device only.
  (function () {
    const box = document.getElementById('since'); if (!box) return;
    const KEY = 'dm-lastseen', HOUR = 3600000;
    let last = null, since = 0;
    try { last = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {}
    // Keep the same "since" for the whole visit, so clicking around and coming back doesn't wipe the list
    try { since = Number(sessionStorage.getItem('dm-since')) || 0; } catch {}
    if (!since) { since = last?.t || 0; try { sessionStorage.setItem('dm-since', String(since)); } catch {} }
    const seenNights = new Set(last?.nights || []);
    const save = nights => { try { localStorage.setItem(KEY, JSON.stringify({ t: Date.now(), nights: nights.slice(-40) })); } catch {} };
    const getJ = u => window.dmGet(u, { cache: 'no-store' }).then(d => d || {});
    // First visit: just remember it (only the game nights are needed for that). Back within 6 hours: same visit,
    // nothing new to show and nothing to fetch (the clock isn't reset).
    if (!since) { if (!last) getJ('/api/gamenights').then(gn => save((gn.nights || []).map(n => n.id))); return; }
    if (Date.now() - since < 6 * HOUR) return;
    Promise.all([getJ('/api/ask'), getJ('/api/gamenights'), getJ('/api/content/updates'), getJ('/api/log'), getJ('/api/youtube')]).then(([ask, gn, up, log, yt]) => {
      const nightIds = (gn.nights || []).map(n => n.id);
      const after = t => { const ms = typeof t === 'number' ? t : Date.parse(t); return ms > since; };
      const items = [];
      const answers = (ask.answers || []).filter(a => after(a.at));
      if (answers.length) items.push({ href: '/mail/#ask', icon: '❓', text: answers.length === 1 ? `New answer: “${answers[0].q.slice(0, 70)}${answers[0].q.length > 70 ? '…' : ''}”` : `${answers.length} new answers on Ask the Captain` });
      const nights = (gn.nights || []).filter(n => !seenNights.has(n.id) && n.open);
      for (const n of nights.slice(0, 2)) items.push({ href: '#gnights', icon: '🎮', text: `New game night: ${n.game}, ${new Date(n.at).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}${n.left ? '' : ' (full, waitlist open)'}` });
      const posts = (up.updates || []).filter(u => after(u.date + 'T23:59:59'));
      if (posts.length) items.push({ href: '/map/#new', icon: '📌', text: posts.length === 1 ? `Site update: ${posts[0].title}` : `${posts.length} site updates on the notice board` });
      const vids = (yt.videos || []).filter(v => after(v.published));
      if (vids.length) items.push({ href: vids.length === 1 ? vids[0].url : '#highlights', icon: '▶️', text: vids.length === 1 ? `New video: ${vids[0].title}` : `${vids.length} new videos` });
      const entries = (log.entries || []).filter(e => after(e.at));
      if (entries.length) items.push({ href: '/mail/', icon: '✍️', text: `${entries.length} new Ship’s Log ${entries.length === 1 ? 'entry' : 'entries'}` });
      save([...new Set([...seenNights, ...nightIds])]);
      if (!items.length) return;
      const days = Math.round((Date.now() - since) / 86400000);
      document.getElementById('since-when').textContent = days < 1 ? 'earlier today' : days === 1 ? 'yesterday' : days < 60 ? `${days} days ago` : 'a while back';
      const list = document.getElementById('since-list');
      list.replaceChildren(...items.slice(0, 5).map(i => {
        const li = document.createElement('li'), a = document.createElement('a');
        a.href = i.href; if (/^https:/.test(i.href)) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
        const ic = document.createElement('span'); ic.setAttribute('aria-hidden', 'true'); ic.textContent = i.icon;
        a.append(ic, document.createTextNode(' ' + i.text)); li.append(a); return li;
      }));
      box.hidden = false;
      document.getElementById('since-x').addEventListener('click', () => { box.hidden = true; });
    });
  })();

// The Journey So Far preview: up to 3 milestones Dismeigh featured in the dashboard (hidden until there are some)
(() => {
  const sec = document.getElementById('journey-strip'), ol = document.getElementById('jr-mini');
  if (!sec || !ol) return;
  const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  fetch('/api/journey?featured=1').then(r => (r.ok ? r.json() : null)).then(d => {
    const f = d?.featured || []; if (!f.length) return;
    ol.innerHTML = f.map(s => `<li class="jr-mini-item"><a href="/journey/#session-${Number(s.session)}">${s.image ? `<img src="${esc(s.image.src)}" alt="" width="${Number(s.image.w)}" height="${Number(s.image.h)}" loading="lazy" decoding="async">` : ''}<span class="jr-num">Session ${String(Number(s.session)).padStart(3, '0')}</span><span class="jr-mini-title">${esc(s.title)}</span>${s.when ? `<span class="jr-mini-when">${esc(s.when)}</span>` : ''}</a></li>`).join('');
    sec.hidden = false;
  }).catch(() => {});
})();

// Intro trailer ("More Than Meets the Eye"): hidden until Dismeigh switches it on with a real video. Nothing loads or
// plays by itself: the poster and a play button show, and the video (or YouTube player) loads only after a press.
(() => {
  const sec = document.getElementById('trailer'); if (!sec) return;
  const $ = id => document.getElementById(id);
  fetch('/api/trailer').then(r => (r.ok ? r.json() : null)).then(t => {
    if (!t?.on || (!t.video && !t.youtube)) return;
    if (t.placement === 'middle') document.getElementById('session')?.before(sec);
    $('trailer-heading').textContent = t.title || 'Dismeigh: More Than Meets the Eye';
    if (t.description) { $('trailer-desc').textContent = t.description; $('trailer-desc').hidden = false; }
    if (t.poster) { $('trailer-poster').src = t.poster; $('trailer-poster').hidden = false; }
    $('trailer-play').setAttribute('aria-label', `Play ${t.title || 'the trailer'}`);
    if (t.transcript) {
      const box = $('trailer-transcript-text'); box.replaceChildren(...t.transcript.split('\n\n').map(p => Object.assign(document.createElement('p'), { textContent: p })));
      $('trailer-transcript').hidden = false;
    }
    $('trailer-play').addEventListener('click', () => {
      const stage = $('trailer-stage');
      if (t.video) {
        const v = document.createElement('video'); v.controls = true; v.playsInline = true; v.preload = 'auto'; v.autoplay = true;
        if (t.poster) v.poster = t.poster;
        v.setAttribute('aria-label', t.title || 'Trailer');
        const src = document.createElement('source'); src.src = t.video.src; src.type = t.video.type; v.append(src);
        if (t.captions) { const tr = document.createElement('track'); tr.kind = 'captions'; tr.srclang = 'en'; tr.label = 'English'; tr.src = t.captions; v.append(tr); }
        stage.replaceChildren(v); v.focus();
      } else {
        const f = document.createElement('iframe'); f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(t.youtube)}?autoplay=1&cc_load_policy=1&rel=0`;
        f.title = t.title || 'Trailer'; f.allowFullscreen = true; f.setAttribute('allow', 'autoplay; encrypted-media; fullscreen; picture-in-picture');
        stage.replaceChildren(f); f.focus();
      }
    });
    sec.hidden = false;
  }).catch(() => {});
})();

// The Signal: the latest few things happening across the channel, work, voice, the car (lib/signal.js)
(() => {
  const sec = document.getElementById('signal'), ol = document.getElementById('sig-home');
  if (!sec || !ol) return;
  fetch('/api/signal?home=1').then(r => (r.ok ? r.json() : null)).then(d => {
    const items = d?.items || []; if (!items.length) return;
    ol.replaceChildren(...items.map(window.dismeighSignalItem || (() => document.createElement('li'))));
    sec.hidden = false;
  }).catch(() => {});
})();

