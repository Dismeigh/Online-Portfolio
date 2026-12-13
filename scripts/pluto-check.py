"""Homepage check for "Twitch chat steers Pluto" and the /cat/ "Bring Pluto home" section.
Nothing connects to Twitch: the browser's WebSocket is swapped for a fake that plays the chat lines below.
Checks: no chat connection until Dismeigh is live, and never on other pages; only real commands count; the status
bar appears and shows what chat asked for; the close button stops it; the 3D preview draws and the AR files are
served with the types phones need.

    python3 scripts/pluto-check.py
"""
import os, sys, json
sys.path.insert(0, os.path.dirname(__file__))
from screens import start_server
from playwright.sync_api import sync_playwright

LINES = [':a!a@x PRIVMSG #dismeigh :hello everyone', ':b!b@x PRIVMSG #dismeigh :!jump', ':c!c@x PRIVMSG #dismeigh :!notacommand',
         ':d!d@x PRIVMSG #dismeigh :!ZOOMIES lol', ':e!e@x PRIVMSG #dismeigh :!knock']
INIT = """window.__ws = 0; window.__sent = [];
window.WebSocket = class { constructor(u) { window.__ws++; window.__url = u; setTimeout(() => { this.onopen && this.onopen(); %s.forEach((l, i) => setTimeout(() => this.onmessage({ data: l + '\\r\\n' }), 500 + i * 700)); }, 50); } send(m) { window.__sent.push(m); } close() {} };
""" % json.dumps(LINES)
GO_LIVE = "window.dismeighLive = true; dispatchEvent(new CustomEvent('dismeigh:live', { detail: true }))"

def main():
    proc, url = start_server(); problems = []
    def check(ok, what):
        if not ok: problems.append(what)
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(); errs = []
            pg = b.new_page(service_workers='block'); pg.on('pageerror', lambda e: errs.append(str(e))); pg.add_init_script(INIT)
            pg.goto(url + '/'); pg.wait_for_timeout(1200)
            check(pg.evaluate('window.__ws') == 0, 'connected to chat while offline')
            pg.evaluate(GO_LIVE); pg.wait_for_timeout(1500)
            check(pg.evaluate('window.__url') == 'wss://irc-ws.chat.twitch.tv:443', 'did not connect to Twitch chat when live')
            check(any(s.startswith('NICK justinfan') for s in pg.evaluate('window.__sent')), 'did not join anonymously')
            check(not any(s.startswith('PRIVMSG') for s in pg.evaluate('window.__sent')), 'sent a chat message')
            check(pg.is_visible('.cat-steer'), 'status bar did not appear after a command')
            check(pg.evaluate("document.querySelector('.ship-cat').classList.contains('is-steered')"), 'Pluto did not come up on screen')
            seen = set()
            for _ in range(14):
                pg.wait_for_timeout(500); t = pg.text_content('.cat-steer-last') or ''
                if t: seen.add(t)
            check({'Chat says: !jump', 'Chat says: !zoomies', 'Chat says: !knock'} <= seen, f'commands not acted on: {sorted(seen)}')
            check('Chat says: !notacommand' not in seen, 'acted on an unknown command')
            check(not pg.evaluate("document.querySelector('.cat-steer').textContent.includes('hello')"), 'showed chat text that is not a command')
            pg.click('.cat-steer-x'); pg.wait_for_timeout(300)
            check(not pg.is_visible('.cat-steer'), 'close button did not hide the bar')
            other = b.new_page(service_workers='block'); other.add_init_script(INIT); other.goto(url + '/garage/'); other.wait_for_timeout(800)
            other.evaluate(GO_LIVE); other.wait_for_timeout(800)
            check(other.evaluate('window.__ws') == 0, 'connected to chat on a page other than the homepage')
            cat = b.new_page(service_workers='block', viewport={'width': 1100, 'height': 900}); cat.on('pageerror', lambda e: errs.append(str(e)))
            cat.goto(url + '/cat/'); cat.wait_for_timeout(1500)
            painted = cat.evaluate("(() => { const c = document.getElementById('ar-canvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; })()")
            check(painted > 2000, 'the 3D preview did not draw')
            for f, t in (('pluto.usdz', 'model/vnd.usdz+zip'), ('pluto.glb', 'model/gltf-binary')):
                r = cat.evaluate(f"fetch('/cat/ar/{f}').then(r => [r.status, r.headers.get('content-type')])")
                check(r == [200, t], f'{f} served as {r}')
            check(not errs, f'page errors: {errs}')
            b.close()
    finally:
        proc.terminate()
    if problems:
        print('PROBLEMS:'); [print(' -', x) for x in problems]; sys.exit(1)
    print('Pluto checks passed.')

if __name__ == '__main__':
    main()
