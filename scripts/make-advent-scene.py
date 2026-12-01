"""Draws the December countdown's picture (dist/advent/scene.svg): pixel art of Pluto (the ship's cat) on Christmas Eve, sitting
in his gift box by the fireplace, with the tree, stockings and the ship flying past the window. Like a real advent
calendar, the picture is printed across the doors. Same pixel style as the footer cat. Run: python3 scripts/make-advent-scene.py"""
import os, random
W, H = 100, 160                      # pixels (the board is 5 x 8 doors)
r = random.Random(1225)
G = [[None] * W for _ in range(H)]
def px(x, y, c):
    if 0 <= x < W and 0 <= y < H and c: G[y][x] = c
def rect(x, y, w, h, c):
    for yy in range(y, y + h):
        for xx in range(x, x + w): px(xx, yy, c)
def sprite(rows, x0, y0, pal, scale=1):
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch in pal:
                rect(x0 + x * scale, y0 + y * scale, scale, scale, pal[ch])

# ---- Room ----
rect(0, 0, W, H, '#3a2338')                                      # wallpaper
for x in range(0, W, 6): rect(x, 0, 1, 112, '#432a41')           # stripes
for y in range(8, 112, 12):
    for x in range(3, W, 6): px(x, y, '#5b3b56')                 # little dots
rect(0, 112, W, 4, '#6e4523'); rect(0, 116, W, 2, '#8a5a32')     # chair rail
rect(0, 118, W, 18, '#4a2d22')                                   # wainscot
for x in range(0, W, 10): rect(x, 119, 1, 16, '#3c241b')
rect(0, 136, W, 24, '#7a4a2c')                                   # floor boards
for y in (141, 147, 153): rect(0, y, W, 1, '#5e3820')
for x, y in ((14, 136), (40, 141), (66, 136), (88, 147), (25, 147), (58, 153)): rect(x, y, 1, 6, '#5e3820')

# ---- Window with the night sky and the ship ----
wx, wy, ww, wh = 8, 14, 42, 40
rect(wx - 3, wy - 3, ww + 6, wh + 6, '#6e4523')
rect(wx, wy, ww, wh, '#13204a')
for _ in range(26): px(wx + r.randrange(ww), wy + r.randrange(wh - 8), r.choice(['#fff8e0', '#cfd8ff', '#ffe8a0']))
rect(wx, wy + wh - 7, ww, 7, '#dfe7ff'); rect(wx, wy + wh - 8, ww, 1, '#ffffff')    # snow outside
for _ in range(18): px(wx + r.randrange(ww), wy + r.randrange(wh - 8), '#ffffff')  # falling snow
SHIP = ['....RRRR....', '..RRRRRRRRB.', 'YRRwRwRwRRRB', '..RRRRRRRRB.', '....RRRR....']
sprite(SHIP, wx + 9, wy + 12, {'R': '#d23a2f', 'B': '#9fd4ff', 'w': '#ffe08a', 'Y': '#ffb03d'})
for i in range(6): px(wx + 2 + i, wy + 14, '#ffd98a' if i % 2 else None)
rect(wx + ww // 2 - 1, wy, 2, wh, '#6e4523'); rect(wx, wy + wh // 2 - 1, ww, 2, '#6e4523')   # window frame cross
rect(wx - 4, wy + wh + 3, ww + 8, 3, '#8a5a32')                                         # sill
rect(wx - 5, wy - 6, 8, wh + 12, '#a02a26'); rect(wx + ww - 3, wy - 6, 8, wh + 12, '#a02a26')  # curtains
for y in range(wy - 6, wy + wh + 6, 3): px(wx - 2, y, '#7a1d1b'); px(wx + ww + 1, y, '#7a1d1b')

# ---- Garland with lights along the top ----
for x in range(W):
    y = 4 + int(2.2 * abs(((x % 25) - 12.5) / 12.5) * -1 + 2)
    px(x, y, '#2f7d3b'); px(x, y + 1, '#23683a')
    if x % 5 == 2: px(x, y + 2, ['#ff5a4f', '#ffd36b', '#6fd0ff', '#7be08a', '#ff8ad0'][(x // 5) % 5])

# ---- Fireplace (right) with stockings ----
fx, fy = 58, 72
rect(fx - 4, fy - 4, 46, 4, '#8a5a32'); rect(fx - 4, fy - 5, 46, 1, '#a87444')   # mantel
rect(fx, fy, 38, 40, '#8f3a2a')                                                  # bricks
for yy in range(fy, fy + 40, 4):
    rect(fx, yy, 38, 1, '#6e2a20')
    for xx in range(fx + (0 if (yy // 4) % 2 else 4), fx + 38, 8): rect(xx, yy, 1, 4, '#6e2a20')
rect(fx + 8, fy + 14, 22, 26, '#1a0e0a')                                         # firebox
FIRE = ['.....y.....', '....yoy....', '...yooy..y.', '..yoORoy.yo', '.yoORRRoyoy', 'yoORRRRROoy', 'oORRRRRRROo', 'BBBBBBBBBBB']
sprite(FIRE, fx + 8, fy + 31, {'y': '#ffe08a', 'o': '#ffb03d', 'O': '#ff8a2c', 'R': '#d23a2f', 'B': '#4a2d22'}, 2)
rect(fx + 8, fy + 14, 22, 1, '#2a1610')
# candles and a pixel clock on the mantel
for cx in (fx + 2, fx + 33):
    rect(cx, fy - 11, 2, 7, '#efe6d2'); px(cx, fy - 12, '#ffd36b'); px(cx + 1, fy - 13, '#ffb03d')
# stockings (the little one with a paw print is the cat's)
def stocking(x, y, c, paw=False, small=False):
    h = 10 if small else 14
    rect(x, y, 6, 3, '#f4efe4'); rect(x, y + 3, 6, h, c); rect(x - 3, y + h, 9, 4, c); rect(x - 3, y + h + 4, 7, 1, c)
    if paw: px(x + 2, y + 7, '#f4efe4'); px(x + 4, y + 7, '#f4efe4'); rect(x + 2, y + 9, 3, 2, '#f4efe4')
stocking(fx + 4, fy, '#d23a2f'); stocking(fx + 16, fy, '#2f7d3b'); stocking(fx + 29, fy, '#3a64c8', paw=True, small=True)

# ---- Christmas tree (left) ----
tx, ty = 18, 64
for i in range(44):
    half = 2 + int(i * 0.42) + (2 if i % 11 > 7 else 0)
    rect(tx - half, ty + i, half * 2 + 1, 1, '#2f7d3b' if (i // 4) % 2 else '#3a9a50')
rect(tx - 2, ty + 44, 5, 6, '#6e4523')
sprite(['..Y..', '.YYY.', 'YYYYY', '.Y.Y.'], tx - 2, ty - 5, {'Y': '#ffd36b'})
for _ in range(22):
    i = r.randrange(4, 42); half = 2 + int(i * 0.42)
    px(tx + r.randrange(-half, half + 1), ty + i, r.choice(['#d23a2f', '#ffd36b', '#6fd0ff', '#ec7fa0', '#efe6d2']))
for i in range(6, 42, 7):                                                         # tinsel
    half = 2 + int(i * 0.42)
    for k in range(-half, half + 1, 2): px(tx + k, ty + i + (k // 2) % 2, '#e3a92b')

# ---- Rug ----
rect(14, 140, 72, 14, '#8f1f1a'); rect(16, 142, 68, 10, '#b73b2c')
for x in range(18, 84, 4): px(x, 147, '#e3a92b')
for x in range(14, 86, 2): px(x, 154, '#e3a92b')

# ---- Presents ----
def present(x, y, w, h, c, ribbon):
    rect(x, y, w, h, c); rect(x + w // 2 - 1, y, 2, h, ribbon); rect(x, y + h // 3, w, 2, ribbon)
    px(x + w // 2 - 2, y - 1, ribbon); px(x + w // 2 + 1, y - 1, ribbon); px(x + w // 2 - 3, y - 2, ribbon); px(x + w // 2 + 2, y - 2, ribbon)
present(3, 124, 12, 12, '#3a64c8', '#ffd36b'); present(15, 128, 9, 8, '#ec7fa0', '#efe6d2'); present(26, 130, 8, 6, '#7b4bb7', '#ffd36b')

# ---- Pluto, the ship's cat, sitting in his gift box, wearing a Santa hat ----
CAT = ['.........o...o..', '........opo.opo.', '........ooowooo.', '.......ooeowoeoo', '.......oowwpwwoo', '........owwwwwo.', '....ooooooowwwo.', '...ooddooddwwwo.',
       '..oooddooowwwoo.', 'o.ooooooooowwwo.', 'o.ooooooooowwwo.', '.oooooooooowwwo.', '..ww.ww...ww.ww.']
HAT = ['....W', '..RR.', '.RRR.', 'WWWWW']
S = 3; cx, cy = 25, 100
sprite(HAT, cx + 9 * S, cy - 3 * S, {'R': '#d23a2f', 'W': '#f4efe4'}, S)
sprite(CAT, cx, cy, {'o': '#7a808c', 'd': '#6b707c', 'w': '#f3f1ec', 'p': '#eaa2a8', 'e': '#141416'}, S)
# the box it sits in (front panel covers the cat's legs), lid leaning beside it
bx, by = cx + 1, cy + 10 * S
rect(bx, by, 46, 18, '#2f9a4a'); rect(bx, by, 46, 2, '#3fb35c'); rect(bx + 20, by, 5, 18, '#e3a92b'); rect(bx, by + 6, 46, 4, '#e3a92b')
rect(bx + 48, by + 4, 14, 14, '#2f9a4a'); rect(bx + 53, by + 4, 4, 14, '#e3a92b')
sprite(['YY.YY', 'YYYYY', '.YYY.'], bx + 19, by - 3, {'Y': '#ffd36b'})
# a tag with a paw print
rect(bx + 34, by + 11, 7, 5, '#efe6d2'); px(bx + 36, by + 12, '#6b707c'); px(bx + 38, by + 12, '#6b707c'); rect(bx + 36, by + 14, 3, 1, '#6b707c')
# a ball of yarn
sprite(['.rrr.', 'rRrRr', 'rrRrr', '.rrr.'], 88, 131, {'r': '#ec7fa0', 'R': '#c95a7a'})
for i in range(8): px(80 + i, 135 - (i % 3 == 0), '#ec7fa0')

# ---- Output: runs of same-colored pixels as rects ----
out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W * 5}" height="{H * 5}" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges">']
for y in range(H):
    x = 0
    while x < W:
        c = G[y][x]; x2 = x
        while x2 < W and G[y][x2] == c: x2 += 1
        if c: out.append(f'<rect x="{x}" y="{y}" width="{x2 - x}" height="1" fill="{c}"/>')
        x = x2
out.append('</svg>')
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dist', 'advent', 'scene.svg')
open(path, 'w').write(''.join(out))
print('wrote', path, len(''.join(out)), 'bytes')

# Point the stylesheet at the new picture (?v=<fingerprint>), so browsers and the offline cache don't keep the old one
import hashlib, re as _re
_css=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'styles', 'styles.css')
_v=hashlib.sha1(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dist', 'advent', 'scene.svg'),'rb').read()).hexdigest()[:8]
_t=open(_css,encoding='utf-8').read(); open(_css,'w',encoding='utf-8').write(_re.sub(r'/advent/scene\.svg(\?v=\w+)?', f'/advent/scene.svg?v={_v}', _t))
