#!/usr/bin/env python3
"""Split dist/styles.css into a shared core plus small per-page sheets.

How it decides: every rule's class and id names are looked up in each page's own files (its HTML plus the page-only
scripts it loads). A rule used by app.js (on every page), by 3+ pages, or by nothing we can find (names built at run
time) stays in the core. A rule used by only one or two pages moves to those pages' sheets. Order is kept inside each
file, and page sheets load right after the core.

Usage: python3 scripts/split-css.py            (writes dist/core.css and dist/css/<page>.css, updates every page's
                                                <link> tags with a fingerprint of the file, prints sizes)
       python3 scripts/split-css.py --check    (fails if the built files are out of date; the tests run this)
       python3 scripts/split-css.py --dry-run  (sizes only)
Edit styles/styles.css, then run this. Never edit dist/core.css or dist/css/*.css by hand.
"""
import os, re, sys, gzip, json
import hashlib
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
DIST = os.path.join(ROOT, 'dist')
SRC = os.path.join(ROOT, 'styles', 'styles.css')   # the one stylesheet you edit (not served directly)

def blocks(css):
    """Top-level blocks: (prelude, body) for rules and at-rules; comments are dropped."""
    css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
    out, i, n = [], 0, len(css)
    while i < n:
        j = css.find('{', i)
        if j < 0: break
        semi = css.find(';', i)
        if 0 <= semi < j and css[i:semi].strip().startswith('@'):  # @import / @charset
            out.append((css[i:semi + 1].strip(), None)); i = semi + 1; continue
        depth, k = 0, j
        while k < n:
            if css[k] == '{': depth += 1
            elif css[k] == '}':
                depth -= 1
                if depth == 0: break
            k += 1
        out.append((css[i:j].strip(), css[j + 1:k])); i = k + 1
    return out

TOKEN = re.compile(r'[.#](-?[_a-zA-Z][\w-]*)')
def tokens(sel):
    sel = re.sub(r'\[[^\]]*\]', '', sel)            # attribute selectors
    sel = re.sub(r':(not|is|where|has)\(', ' (', sel)
    return set(TOKEN.findall(sel))

def page_files():
    pages = {}
    for root, _, files in os.walk(DIST):
        for f in files:
            if not f.endswith('.html'): continue
            p = os.path.join(root, f); html = open(p, encoding='utf8').read()
            if not re.search(r'href="/(styles|core)\.css', html): continue
            rel = os.path.relpath(p, DIST)
            key = 'home' if rel == 'index.html' else rel.replace('/index.html', '').replace('.html', '').replace('/', '-')
            text = re.sub(r'<link rel="stylesheet"[^>]*>', '', html)  # our own links must not count as "uses"
            for s in re.findall(r'<script[^>]+src="/([\w./-]+\.js)', html):
                if s != 'app.js' and os.path.exists(os.path.join(DIST, s)): text += open(os.path.join(DIST, s), encoding='utf8').read()
                if s == 'dashboard.js':  # the dashboard's tab files, loaded when their tab opens
                    tabs = os.path.join(DIST, 'dashboard', 'tabs')
                    for f in sorted(os.listdir(tabs)) if os.path.isdir(tabs) else []:
                        if f.endswith('.js'): text += open(os.path.join(tabs, f), encoding='utf8').read()
            pages[key] = (rel, text)
    return pages

def main(dry, check=False):
    css = open(SRC, encoding='utf8').read()
    pages = page_files()
    shared = open(os.path.join(DIST, 'app.js'), encoding='utf8').read()
    word = {}
    def used_in(tok, text):
        k = (tok, id(text))
        if k not in word: word[k] = re.search(r'(?<![\w-])' + re.escape(tok) + r'(?![\w-])', text) is not None
        return word[k]
    def place(sel):
        toks = tokens(sel)
        if not toks: return None                       # element / :root rules: core
        if any(used_in(t, shared) for t in toks): return None
        users = [k for k, (_, text) in pages.items() if any(used_in(t, text) for t in toks)]
        if not users or len(users) >= 3: return None   # unknown (built at run time) or widely used: core
        return users
    core, per = [], {k: [] for k in pages}
    for pre, body in blocks(css):
        if body is None or pre.startswith(('@font-face', '@keyframes', '@-webkit-keyframes', '@property', '@page', '@layer')):
            core.append(pre if body is None else f'{pre}{{{body}}}'); continue
        if pre.startswith(('@media', '@supports', '@container')):
            inner = blocks(body); c_in, p_in = [], {}
            for ipre, ibody in inner:
                t = place(ipre) if ibody is not None and not ipre.startswith('@') else None
                txt = f'{ipre}{{{ibody}}}' if ibody is not None else ipre
                if t is None: c_in.append(txt)
                else:
                    for k in t: p_in.setdefault(k, []).append(txt)
            if c_in: core.append(f'{pre}{{{"".join(c_in)}}}')
            for k, lst in p_in.items(): per[k].append(f'{pre}{{{"".join(lst)}}}')
            continue
        t = place(pre)
        txt = f'{pre}{{{body}}}'
        if t is None: core.append(txt)
        else:
            for k in t: per[k].append(txt)
    mini = lambda s: re.sub(r'\s*([{};:,>])\s*', r'\1', re.sub(r'\s+', ' ', s)).replace(';}', '}')
    core_css = '\n'.join(core)
    sizes = {'styles.css (now)': len(gzip.compress(css.encode())), 'core.css': len(gzip.compress(core_css.encode()))}
    report = {}
    for k, lst in per.items():
        if lst: report[k] = len(gzip.compress('\n'.join(lst).encode()))
    if not check: print(json.dumps({'gzip bytes': sizes, 'page sheets (gzip bytes)': dict(sorted(report.items(), key=lambda x: -x[1]))}, indent=1))
    if dry: return
    banner = '/* Built from styles/styles.css by scripts/split-css.py. Edit that file, then run the script again. */\n'
    files = {'core.css': banner + core_css + '\n'}
    for k, lst in per.items():
        if lst: files[f'css/{k}.css'] = banner + '\n'.join(lst) + '\n'
    fp = {name: hashlib.sha256(body.encode()).hexdigest()[:10] for name, body in files.items()}
    # Each page links the core plus its own sheet (if it has one), with a fingerprint so browsers fetch changes right away
    html_out = {}
    for k, (rel, _) in pages.items():
        path = os.path.join(DIST, rel); html = open(path, encoding='utf8').read()
        links = f'<link rel="stylesheet" href="/core.css?v={fp["core.css"]}">' + (f'<link rel="stylesheet" href="/css/{k}.css?v={fp[f"css/{k}.css"]}">' if f'css/{k}.css' in files else '')
        new = re.sub(r'<link rel="stylesheet" href="/(?:styles|core)\.css\?v=[\w]+">(?:<link rel="stylesheet" href="/css/[\w-]+\.css\?v=\w+">)?', links, html, count=1)
        html_out[path] = new
    # The service worker keeps the home and offline pages' styles for offline use: point it at the current files
    swp = os.path.join(DIST, 'sw.js'); sw = open(swp, encoding='utf8').read()
    sw_new = re.sub(r"'/(core\.css|css/[\w-]+\.css)\?v=\w+'", lambda m: f"'/{m.group(1)}?v={fp.get(m.group(1), '0')}'", sw)
    html_out[swp] = sw_new
    stale = [n for n, body in files.items() if not os.path.exists(os.path.join(DIST, n)) or open(os.path.join(DIST, n), encoding='utf8').read() != body]
    stale += [os.path.relpath(p, DIST) for p, h in html_out.items() if open(p, encoding='utf8').read() != h]
    old_css = [f'css/{f}' for f in os.listdir(os.path.join(DIST, 'css'))] if os.path.isdir(os.path.join(DIST, 'css')) else []
    stale += [f for f in old_css if f.endswith('.css') and f not in files]
    if check:
        if stale: print('Out of date (run python3 scripts/split-css.py):', ', '.join(stale)); sys.exit(1)
        print('CSS is up to date.'); return
    os.makedirs(os.path.join(DIST, 'css'), exist_ok=True)
    for f in old_css:
        if f.endswith('.css') and f not in files: os.remove(os.path.join(DIST, f))
    for n, body in files.items(): open(os.path.join(DIST, n), 'w', encoding='utf8').write(body)
    for p, h in html_out.items(): open(p, 'w', encoding='utf8').write(h)
    json.dump(fp, open(os.path.join(DIST, 'css', 'versions.json'), 'w'), indent=1)
    print('Wrote', len(files), 'files and updated', len(html_out) - 1, 'pages and the service worker.')

if __name__ == '__main__': main('--dry-run' in sys.argv, '--check' in sys.argv)
