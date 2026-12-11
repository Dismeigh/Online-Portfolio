#!/usr/bin/env python3
"""Screenshot checks: catch layout breaks before they go live.

Takes phone (390 wide) and desktop (1280 wide) screenshots of the main pages on the local test server
(scripts/devserver.mjs) and compares each one with the saved picture in tests/screens/. If a page changed by more
than a little, it fails and writes the new picture plus a "diff" picture (changed spots in red) to screens-out/.

  python3 scripts/screens.py            compare (fails if something moved)
  python3 scripts/screens.py --update   save the current pictures as the new normal
  python3 scripts/screens.py --only card  just the pages whose name contains "card"

Things that change on their own (the clock, live status, schedule, counters, random quotes, the ship's cat, videos)
are frozen or blacked out so they don't cause false alarms. GitHub runs this on every push (.github/workflows/screens.yml);
after an intended design change, put [new look] in the commit message (or run that workflow with "update" ticked).
Needs: pip install playwright pillow && python3 -m playwright install chromium
"""
import os, sys, json, socket, subprocess, time, datetime
from PIL import Image, ImageChops

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
BASE = os.path.join(ROOT, 'tests', 'screens')
OUT = os.path.join(ROOT, 'screens-out')

PAGES = {  # name: path
    'home': '/', 'work': '/work/', 'voice': '/voice/', 'press': '/press/', 'card': '/card/',
    'garage': '/garage/', 'crew': '/crew/', 'shelf': '/shelf/', 'ask': '/mail/#ask', 'arcade': '/arcade/',
}
SIZES = {'phone': (390, 844, 1, True), 'desktop': (1280, 800, 1, False)}  # width, height, pixel ratio, touch
# Parts of pages that change by themselves: covered with a solid box in every picture
MASK = [
    'iframe', 'video', '.footer-quote', '[class*="odometer"]', '[class*="visitor"]', '[id*="visitor"]', '.ship-cat', '[class*="cat-"]',
    '[class*="live"]', '[id*="live"]', '[class*="schedule"]', '[id*="schedule"]', '[class*="countdown"]', '[class*="today"]',
    'time', '[data-when]', '.site-banner', '[class*="discord-online"]', '[id*="discord"]',
]
FROZEN = datetime.datetime(2026, 9, 9, 15, 0, tzinfo=datetime.timezone.utc)  # a plain Wednesday: no holiday look
# Same "random" numbers on every run (random quotes, confetti, the cat)
# Messages whose wording depends on how a request went (and so can change a page's height): fixed to one wording
STEADY = {'#board-msg': 'No scores yet. Be the first on the board.',
          # The footer quote is random and can be one or two lines; the cat's wandering also uses random numbers,
          # so which quote shows depends on timing. One fixed short line keeps every page the same height.
          '.footer-quote': 'A steady one-line quote.',
          # The cat signs the Ship's Log with a different line each week
          '.log-entry.is-cat .log-entry-msg': 'A steady line from the ship\u2019s cat.'}
# The footer cat's height changes with its pose (sitting, walking, napping): give it one fixed box
STEADY_CSS = '.ship-cat { height: 39px !important; overflow: hidden !important; }'
SEEDED = 'let s=1234567;Math.random=()=>((s=(s*16807)%2147483647)/2147483647);'
LIMIT = 0.004       # more than 0.4% of the pixels changed = something moved
NOISE = 48          # per-channel difference that counts as a change (ignores tiny anti-aliasing shifts)

def free_port():
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0)); return s.getsockname()[1]

def start_server():
    port = free_port()
    proc = subprocess.Popen(['node', os.path.join(ROOT, 'scripts', 'devserver.mjs'), str(port)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(100):
        try:
            with socket.create_connection(('127.0.0.1', port), timeout=0.2): return proc, f'http://127.0.0.1:{port}'
        except OSError: time.sleep(0.1)
    proc.kill(); sys.exit('The local test server did not start.')

def shoot(browser, url, size):
    w, h, dpr, touch = SIZES[size]
    ctx = browser.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr, has_touch=touch, is_mobile=touch,
                              reduced_motion='reduce', bypass_csp=True, locale='en-US', timezone_id='America/New_York', service_workers='block')
    page = ctx.new_page()
    page.clock.set_fixed_time(FROZEN)
    page.add_init_script(SEEDED + "try{localStorage.setItem('dismeigh-intro','1');localStorage.setItem('dm-welcome','1');localStorage.setItem('dm-cat-hide','1')}catch{}")
    origin = url.split('/', 3)[:3]; origin = '/'.join(origin)
    page.route('**/*', lambda r, q: r.continue_() if q.url.startswith(origin) else r.abort())
    page.goto(url + ('&' if '?' in url else '?') + 'season=off', wait_until='load')
    page.evaluate('document.fonts.ready')
    try: page.wait_for_load_state('networkidle', timeout=8000)
    except Exception: pass
    page.wait_for_timeout(1200)
    # Scroll through once so lazy pictures and scroll-in effects settle, then back to the top
    page.evaluate('async()=>{for(let y=0;y<document.body.scrollHeight;y+=600){scrollTo(0,y);await new Promise(r=>setTimeout(r,40))}scrollTo(0,0)}')
    # Wait (up to 8 s) for pictures to finish; one that never loads (blocked outside link) isn't a reason to stop
    page.evaluate('() => Promise.race([Promise.all([...document.images].map(i => i.decode().catch(() => {}))), new Promise(r => setTimeout(r, 8000))])')
    try: page.wait_for_load_state('networkidle', timeout=8000)
    except Exception: pass
    page.wait_for_timeout(1500)
    # Anything still saying "Loading..." (like the arcade scoreboard) gets up to 8 s more to fill in
    try: page.wait_for_function(r'() => !/Loading\u2026|Loading\.\.\./.test(document.body.innerText)', timeout=8000)
    except Exception: pass
    page.evaluate('s => { for (const [sel, t] of Object.entries(s)) document.querySelectorAll(sel).forEach(e => { e.textContent = t; e.hidden = false; }); }', STEADY)
    page.add_style_tag(content=STEADY_CSS)
    page.evaluate('() => { document.activeElement?.blur?.(); scrollTo(0, 0); }'); page.wait_for_timeout(300)
    masks = [page.locator(sel) for sel in MASK]
    png = page.screenshot(full_page=True, animations='disabled', caret='hide', mask=masks, mask_color='#ff00ff')
    # Heights of the main parts, so a "size changed" report can say which part grew or shrank
    layout = page.evaluate('() => Object.fromEntries([...document.querySelectorAll("main [id], main section, footer")].slice(0, 120).map((e, i) => [(e.id ? "#" + e.id : e.tagName.toLowerCase() + ":" + i), Math.round(e.getBoundingClientRect().height)]))')
    ctx.close()
    return png, layout

def compare(old_path, new_png, name):
    import io
    new = Image.open(io.BytesIO(new_png)).convert('RGB')
    old = Image.open(old_path).convert('RGB')
    if old.size != new.size:
        return f'size changed {old.size[0]}x{old.size[1]} -> {new.size[0]}x{new.size[1]}', new, None
    diff = ImageChops.difference(old, new).convert('L').point(lambda v: 255 if v > NOISE else 0)
    changed = diff.histogram()[255]
    share = changed / (new.size[0] * new.size[1])
    if share <= LIMIT: return None, new, None
    marked = Image.blend(new, Image.new('RGB', new.size, (255, 255, 255)), 0.6)
    marked.paste(Image.new('RGB', new.size, (220, 0, 0)), mask=diff)
    return f'{share * 100:.2f}% of the picture changed', new, marked

def main():
    update = '--update' in sys.argv
    only = sys.argv[sys.argv.index('--only') + 1] if '--only' in sys.argv else ''
    from playwright.sync_api import sync_playwright
    os.makedirs(BASE, exist_ok=True); os.makedirs(OUT, exist_ok=True)
    proc, url = start_server()
    problems, made = [], []
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            for name, path in PAGES.items():
                if only and only not in name: continue
                for size in SIZES:
                    key = f'{name}-{size}'; base = os.path.join(BASE, key + '.png')
                    png, layout = shoot(browser, url + path, size)
                    lay = base[:-4] + '.json'
                    if update or not os.path.exists(base):
                        open(base, 'wb').write(png); json.dump(layout, open(lay, 'w')); made.append(key); continue
                    why, new, marked = compare(base, png, key)
                    if why:
                        if why.startswith('size') and os.path.exists(lay):
                            old = json.load(open(lay))
                            moved = [f'{k} {old.get(k)}->{v}' for k, v in layout.items() if old.get(k) != v][:8]
                            if moved: why += ' (' + ', '.join(moved) + ')'
                        problems.append(f'{key}: {why}')
                        new.save(os.path.join(OUT, key + '-new.png'))
                        if marked: marked.save(os.path.join(OUT, key + '-diff.png'))
                    print(f"{'CHANGED' if why else 'ok':8} {key}", flush=True)
            browser.close()
    finally:
        proc.kill()
    if made: print('Saved as the new normal:', ', '.join(made))
    if problems:
        print('\nThese pages look different from their saved pictures:\n  ' + '\n  '.join(problems))
        print('See screens-out/ (*-diff.png marks the changed spots in red). If the change was on purpose, accept it with --update.')
        sys.exit(1)

if __name__ == '__main__':
    main()
