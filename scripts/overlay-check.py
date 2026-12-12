"""Stream overlay behavior check: feeds made-up Twitch chat into the cat overlay (/overlay/?w=cat) and checks what Pluto
says and remembers (Pluto remembers you: welcome-backs, ship ranks, !forgetme, bots ignored, 60-day forgetting).
Nothing connects to Twitch: the browser's WebSocket is swapped for a fake that plays the chat lines below.

    python3 scripts/overlay-check.py
"""
import os, sys, json, time
sys.path.insert(0, os.path.dirname(__file__))
from screens import start_server
from playwright.sync_api import sync_playwright

D = 86400000
def main():
    now = int(time.time() * 1000)
    seed = {'juniper': {'l': now - 3 * D, 's': 2, 'g': 'R.E.P.O.', 'x': {'n': 4, 'g': 'R.E.P.O.'}},
            'ziggy': {'l': now - 20 * D, 's': 6, 'g': 'Fallout 4', 'x': None},
            'shy': {'l': now - 5 * D, 's': 6, 'g': 'Phasmophobia', 'x': None},
            'ancient': {'l': now - 70 * D, 's': 9, 'g': 'Old'}}
    lines = ['@display-name=Juniper :juniper!j@x PRIVMSG #dismeigh :heyyy',
             '@display-name=NewPerson;first-msg=1 :newperson!n@x PRIVMSG #dismeigh :first time here',
             '@display-name=Ziggy :ziggy!z@x PRIVMSG #dismeigh :back again',
             '@display-name=Shy :shy!s@x PRIVMSG #dismeigh :!forgetme',
             '@display-name=Nightbot :nightbot!n@x PRIVMSG #dismeigh :beep',
             '@display-name=Juniper :juniper!j@x PRIVMSG #dismeigh :second message, same stream']
    init = """
localStorage.setItem('dm-pluto-memory', %s); window.__said = [];
window.WebSocket = class { constructor() { setTimeout(() => { this.onopen && this.onopen(); %s.forEach((l, i) => setTimeout(() => this.onmessage({ data: l + '\\r\\n' }), 800 + i * 300)); }, 50); } send() {} close() {} };
new MutationObserver(() => { const s = document.querySelector('.cat-say'); if (s && s.classList.contains('on')) { const t = s.textContent; if (window.__said.at(-1) !== t) window.__said.push(t); } })
  .observe(document, { subtree: true, attributes: true, childList: true, characterData: true });
""" % (json.dumps(json.dumps(seed)), json.dumps(lines))
    proc, url = start_server(); problems = []
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(); pg = b.new_page(service_workers='block'); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.add_init_script(init)
            pg.goto(url + '/overlay/?w=cat&bg=1&every=0')
            for _ in range(60):  # greetings take about 9 seconds each
                pg.wait_for_timeout(1000)
                if len(pg.evaluate('window.__said')) >= 4: break
            said = pg.evaluate('window.__said')
            mem = json.loads(pg.evaluate("localStorage.getItem('dm-pluto-memory')") or '{}')
            b.close()
    finally:
        proc.kill()
    want = [('Promotion!', 'Deckhand Juniper'), ('New crew member!', 'NewPerson'), ('Welcome back!', 'Mechanic Ziggy'), ('Forgotten', 'Shy')]
    for (head, bit), got in zip(want, said + [''] * 4):
        if not (got.startswith(head) and bit in got): problems.append(f'expected "{head} ... {bit}", got "{got}"')
    if any('Juniper' in t for t in said[1:]): problems.append('greeted Juniper twice in one stream')
    if 'nightbot' in mem: problems.append('remembered a bot')
    if 'ancient' in mem: problems.append('kept someone not seen for 70 days')
    if mem.get('juniper', {}).get('s') != 3 or mem.get('ziggy', {}).get('s') != 7: problems.append(f'visit counts wrong: {mem}')
    if 'shy' in mem: problems.append('!forgetme did not erase (nothing with their name may be saved)')
    if errs: problems.append('page errors: ' + '; '.join(errs))
    print('\n'.join(said))
    if problems: print('\nOverlay check failed:\n  ' + '\n  '.join(problems)); sys.exit(1)
    print('Overlay check passed.')

if __name__ == '__main__':
    main()
