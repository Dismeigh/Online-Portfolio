"""Accessibility check (WCAG 2.2 AA basics) for every public page, on a desktop and a phone screen size.

Starts the local test server (scripts/devserver.mjs), opens each page in Chromium, and runs scripts/a11y-check.js on it.
Also tabs through the first controls on each page to make sure you can always see where keyboard focus is.
Any finding fails the run (exit code 1) and is printed with the page it's on. Statement: /accessibility/.

    python3 scripts/a11y.py            # all pages
    python3 scripts/a11y.py /work/     # some pages
"""
import os, sys, json, glob
sys.path.insert(0, os.path.dirname(__file__))
from screens import start_server  # same local test server as the screenshot checks
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKIP = ('/dashboard/', '/overlay/')  # private tools, not public pages
CHECK = open(os.path.join(ROOT, 'scripts', 'a11y-check.js'), encoding='utf8').read()
FOCUS = """() => { const e = document.activeElement; if (!e || e === document.body) return null;
  const cs = getComputedStyle(e); const seen = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== 'none';
  return seen ? null : `${e.tagName.toLowerCase()} "${(e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 40)}"`; }"""

def pages():
    want = sys.argv[1:]
    if want: return want
    found = []
    for f in glob.glob(os.path.join(ROOT, 'dist', '**', 'index.html'), recursive=True):
        u = '/' + os.path.relpath(os.path.dirname(f), os.path.join(ROOT, 'dist')).replace(os.sep, '/') + '/'
        u = '/' if u == '/./' else u
        if not u.startswith(SKIP): found.append(u)
    return sorted(found)

def main():
    proc, url = start_server()
    problems = []
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            for name, (w, h) in (('desktop', (1200, 900)), ('phone', (390, 844))):
                ctx = browser.new_context(viewport={'width': w, 'height': h}, reduced_motion='reduce', service_workers='block', locale='en-US')
                page = ctx.new_page()
                for u in pages():
                    page.goto(url + u + '?fresh=1', wait_until='load')
                    try: page.wait_for_load_state('networkidle', timeout=8000)
                    except Exception: pass
                    page.wait_for_timeout(800)
                    r = page.evaluate(CHECK)
                    found = [f'contrast: {x}' for x in r['contrast']] + [f'no name: {x}' for x in r['noName']] + [f'no description: {x}' for x in r['noAlt']] \
                        + [f'no label: {x}' for x in r['noLabel']] + [f'heading skip: {x}' for x in r['headings']] + [f'too small to tap: {x}' for x in r['small']]
                    if r['h1'] != 1: found.append(f'{r["h1"]} main headings (h1); a page needs exactly one')
                    if not r['lang']: found.append('no page language (lang)')
                    page.evaluate('() => document.activeElement && document.activeElement.blur()')
                    for _ in range(8):
                        page.keyboard.press('Tab'); hid = page.evaluate(FOCUS)
                        if hid: found.append(f'keyboard focus not visible on {hid}'); break
                    problems += [f'{name} {u}: {x}' for x in found]
                ctx.close()
            browser.close()
    finally:
        proc.kill()
    if problems:
        print('\n'.join(problems)); print(f'\n{len(problems)} accessibility problem(s). See /accessibility/ for what the site promises.'); sys.exit(1)
    print('Accessibility check passed: every page, desktop and phone.')

if __name__ == '__main__':
    main()
