// The site's navigation, in one place: the top bar, its dropdowns (the phone Menu shows all of them) and the
// footer. Edit NAV below, then run `node scripts/nav.mjs` to write it into every page. `--check` only reports
// pages that are out of date (the tests run that, so a hand-edited menu can't drift from the rest).
//
// Six sections: Watch, About, Voice, Work, Garage, Explore. A section with one page is a plain link;
// the rest open a dropdown. An item's 5th field ("when") marks a section that stays hidden until it's live
// (lib/livepages.js): it's written with data-when and hidden, and app.js shows it once /api/livepages says so.
import fs from 'node:fs';
import path from 'node:path';

const DIST = new URL('../dist/', import.meta.url).pathname;

export const NAV = [
  { id: 'watch', label: 'Watch', items: [
    ['/#live', 'Live now'], ['/#schedule', 'Stream schedule'], ['/#highlights', 'Clips'], ['/games/', 'Game library'],
    ['/ghosts/', 'Ghost tracker'], ['/vote/', 'Your Choice vote'], ['/rewind/', 'Dismeigh Rewind'],
  ] },
  { id: 'about', label: 'About', items: [
    ['/guide/', 'New viewer guide'], ['/journey/', 'The Journey'], ['/signal/', 'The Signal', 'nav-new-link'], ['/lore/', 'Channel lore'],
    ['/crew/', 'The Crew'], ['/shelf/', 'Dismeigh’s Shelf'], ['/patches/', 'Flight jacket'], ['/cat/', 'Pluto’s diary'],
    ['/transmissions/', 'Transmissions', '', false, 'transmissions'], ['/gear/', 'Captain’s Quarters', '', false, 'gear'],
  ] },
  { id: 'voice', label: 'Voice', href: '/voice/', items: [['/voice/', 'Voice acting']] },
  { id: 'work', label: 'Work', items: [
    ['/work/', 'Work With Dismeigh'], ['/under-the-hood/', 'Under the Hood'], ['/casting/', 'Casting sheet'], ['/checkup/', 'Free check-ups'], ['/press/', 'Press kit'],
  ] },
  { id: 'garage', label: 'Garage', href: '/garage/', items: [['/garage/', 'The Garage']] },
  { id: 'explore', label: 'Explore', items: [
    ['/map/', 'Ship map', 'nav-all-link'], ['/secrets/', 'Secret hints'], ['/arcade/', 'Arcade'], ['/quiz/', 'Crew quiz'],
    ['/mail/', 'Crew mail'], ['/dispatch/', 'The Dispatch'], ['/#support-heading', 'Support & shop'], ['/install/', 'Get the app', 'footer-install', true],
  ] },
];

// Plain-language descriptions under the themed names in the dropdowns, so nobody needs the lore to find things
export const DESC = {
  '/#highlights': 'Featured clips & YouTube', '/games/': 'Every game I’ve streamed', '/ghosts/': 'Phasmophobia hunts', '/vote/': 'Pick the next game',
  '/rewind/': 'My year in review', '/guide/': 'Stream & chat basics', '/journey/': 'History & milestones', '/signal/': 'Latest news & updates',
  '/lore/': 'Running jokes explained', '/crew/': 'Streamer friends', '/shelf/': 'Favorites & recommendations', '/patches/': 'Channel milestones',
  '/cat/': 'Pluto on every stream', '/transmissions/': 'Stories & articles', '/gear/': 'Behind the scenes', '/voice/': 'Characters & narration',
  '/work/': 'Voice, development & collabs', '/under-the-hood/': 'Development portfolio & tools', '/casting/': 'For voice auditions',
  '/checkup/': 'Website & Discord check-ups', '/press/': 'Bios, images & collabs', '/garage/': 'Automotive projects', '/map/': 'Explore the whole site',
  '/secrets/': 'Hidden around the ship', '/arcade/': 'Bounty Run & the leaderboard', '/quiz/': 'Find your crew role', '/mail/': 'Guestbook & questions',
  '/dispatch/': 'Monthly community newspaper',
};

// The footer: the same sections, with the one-page ones paired up so there are no one-link columns
const FOOTER = [
  { h: 'Watch', from: ['watch'] },
  { h: 'About', from: ['about'] },
  { h: 'Work with me', from: ['work', 'voice'] },
  { h: 'Explore', from: ['garage', 'explore'] },
];

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/’/g, '&rsquo;');
const pathOf = href => href.split('#')[0] || null;          // '/#live' is a homepage section, not a page

export function topBar(page, brand) {
  const cur = item => pathOf(item[0]) === page;
  const out = [`<nav class="site-nav has-menu" aria-label="Primary navigation">`, `  ${brand}`];
  for (const g of NAV) {
    const here = g.items.some(cur);
    if (g.href) out.push(`  <a href="${g.href}" class="nav-top"${g.href === page ? ' aria-current="page"' : ''}>${g.label}</a>`);
    else out.push(`  <button class="nav-group" type="button" aria-expanded="false" aria-controls="nav-menu" data-group="${g.id}"${here ? ' data-here' : ''}>${g.label}</button>`);
  }
  out.push(`  <button class="nav-more" type="button" aria-expanded="false" aria-controls="nav-menu">Menu</button>`);
  out.push(`  <span class="fuel-gauge" aria-hidden="true"><span id="fuel-gauge-fill"></span></span>`, `</nav>`);
  out.push(`<div class="nav-menu" id="nav-menu" hidden>`);
  for (const g of NAV) {
    out.push(`  <div class="nav-col" data-group="${g.id}"><p class="nav-col-h">${g.label}</p>`);
    for (const [href, label, cls, , when] of g.items) {
      const c = cls && cls !== 'footer-install' ? ` class="${cls}"` : '';
      const d = DESC[href] ? `<small class="nav-desc">${esc(DESC[href])}</small>` : '';
      out.push(`    <a href="${href}"${c}${pathOf(href) === page ? ' aria-current="page"' : ''}${href === '/install/' ? ' data-install' : ''}${when ? ` data-when="${when}" hidden` : ''}>${d ? `<span>${esc(label)}</span>${d}` : esc(label)}</a>`);
    }
    out.push(`  </div>`);
  }
  out.push(`</div>`);
  return out;
}

export function footer() {
  const byId = Object.fromEntries(NAV.map(g => [g.id, g]));
  const cols = FOOTER.map(c => {
    const li = c.from.flatMap(id => byId[id].items).map(([href, label, cls, install, when]) =>
      install ? `<li data-install><a class="footer-install" href="${href}">${esc(label)}</a></li>` : `<li${when ? ` data-when="${when}" hidden` : ''}><a href="${href}">${esc(label)}</a></li>`).join('');
    return `<div class="footer-col"><p class="footer-col-h">${c.h}</p><ul>${li}</ul></div>`;
  });
  return ['<nav class="footer-nav" aria-label="All pages">', ...cols.map(c => `  ${c}`), '</nav>'];
}

// Pages that get the full top bar (every public page with the shared header) and the footer
const TOP = /( *)<nav class="site-nav[^"]*" aria-label="Primary navigation">[\s\S]*?<\/nav>(\s*<div class="nav-menu" id="nav-menu" hidden>[\s\S]*?\n\1<\/div>)?/;
const FOOT = /( *)<nav class="footer-nav" aria-label="All pages">[\s\S]*?<\/nav>/;
const SKIP = new Set(['spotted', 'card', 'dashboard', 'overlay', 'share', 'booth', 'invoice', 'proposal', 'agree', 'status', 'sponsor', 'casting']);

export function render(file, html) {
  const rel = path.relative(DIST, file).replace(/index\.html$/, '');
  const page = `/${rel}`;
  if (SKIP.has(rel.split('/')[0])) return html;
  let out = html;
  const m = out.match(TOP);
  if (m) {
    const brand = (m[0].match(/<a href="[^"]*" class="nav-brand">[^<]*<\/a>/) || ['<a href="/" class="nav-brand">Dismeigh</a>'])[0];
    out = out.replace(TOP, (all, ind) => topBar(page, brand).map(l => ind + l).join('\n'));
  }
  out = out.replace(FOOT, (all, ind) => footer().map(l => ind + l).join('\n'));
  return out;
}

const pages = [];
const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name === 'index.html') pages.push(p); } };

if (import.meta.url === `file://${process.argv[1]}`) {
  walk(DIST);
  const check = process.argv.includes('--check'), stale = [];
  for (const f of pages) {
    const html = fs.readFileSync(f, 'utf8'), out = render(f, html);
    if (out !== html) { stale.push(path.relative(DIST, f)); if (!check) fs.writeFileSync(f, out); }
  }
  if (check && stale.length) { console.error(`Menu out of date on: ${stale.join(', ')}\nRun: node scripts/nav.mjs`); process.exit(1); }
  console.log(check ? 'Menus up to date.' : `Updated ${stale.length} page(s).`);
}
