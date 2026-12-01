"""Draws the December countdown's picture (dist/advent/scene.svg): a snowy night with the ship flying over a little
village. Like a real advent calendar, the picture is printed across the doors. Run: python3 scripts/make-advent-scene.py"""
import os, random
W, H = 500, 800
r = random.Random(1225)
out = []
add = out.append
add(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" preserveAspectRatio="xMidYMid slice">')
add('<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1430"/><stop offset="0.55" stop-color="#1d2b5c"/><stop offset="1" stop-color="#43497e"/></linearGradient>'
    '<radialGradient id="moon" cx="0.4" cy="0.4"><stop offset="0" stop-color="#fffbe8"/><stop offset="1" stop-color="#f1dca0"/></radialGradient>'
    '<radialGradient id="glow" cx="0.5" cy="0.5"><stop offset="0" stop-color="#ffd98a" stop-opacity="0.55"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient>'
    '<linearGradient id="snow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4f7ff"/><stop offset="1" stop-color="#c9d4ee"/></linearGradient></defs>')
add(f'<rect width="{W}" height="{H}" fill="url(#sky)"/>')
# stars
for _ in range(140):
    x, y, s = r.uniform(0, W), r.uniform(0, 520), r.choice([0.6, 0.8, 1, 1.3, 1.8])
    add(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{s}" fill="#fff8e0" opacity="{r.uniform(0.5, 1):.2f}"/>')
for x, y in [(70, 60), (230, 40), (440, 260), (300, 200), (40, 330)]:  # twinkly cross stars
    add(f'<path d="M{x} {y-7}L{x+1.5} {y-1.5}L{x+7} {y}L{x+1.5} {y+1.5}L{x} {y+7}L{x-1.5} {y+1.5}L{x-7} {y}L{x-1.5} {y-1.5}Z" fill="#fff6cf"/>')
# moon
add('<circle cx="395" cy="120" r="90" fill="url(#glow)"/><circle cx="395" cy="120" r="48" fill="url(#moon)"/>'
    '<circle cx="380" cy="108" r="8" fill="#e8cf8c" opacity="0.6"/><circle cx="410" cy="136" r="5" fill="#e8cf8c" opacity="0.6"/><circle cx="404" cy="100" r="3.5" fill="#e8cf8c" opacity="0.6"/>')
# the ship, flying left to right with a trail
add('<g transform="translate(150 220) rotate(-12)">'
    '<path d="M-150 6 C-100 2 -60 2 -30 4" stroke="#ffd98a" stroke-width="3" stroke-dasharray="2 7" fill="none" opacity="0.8"/>'
    '<path d="M-28 0 L-44 -10 L-40 0 L-44 10 Z" fill="#ff9a3d"/><path d="M-30 0 L-38 -5 L-36 0 L-38 5 Z" fill="#ffe08a"/>'
    '<path d="M-30 -9 L30 -9 C48 -9 58 -4 62 0 C58 4 48 9 30 9 L-30 9 Z" fill="#d23a2f"/>'
    '<path d="M-6 -9 L-20 -26 L4 -9 Z M-6 9 L-20 26 L4 9 Z" fill="#a52a22"/>'
    '<path d="M30 -9 C44 -9 54 -5 58 0 L30 0 Z" fill="#9fd4ff" opacity="0.9"/>'
    '<circle cx="8" cy="0" r="3" fill="#ffe08a"/><circle cx="-6" cy="0" r="3" fill="#ffe08a"/><circle cx="-20" cy="0" r="3" fill="#ffe08a"/></g>')
# far hills
add('<path d="M0 560 C70 520 140 535 200 548 C270 520 350 515 420 540 C460 530 485 535 500 540 L500 800 L0 800 Z" fill="#8f9cc8"/>')
add('<path d="M0 600 C90 570 170 580 250 595 C330 575 420 570 500 590 L500 800 L0 800 Z" fill="#c3cde8"/>')
def pine(x, y, s, c='#1f5a3a'):
    add(f'<path d="M{x} {y-60*s} L{x+22*s} {y-20*s} L{x+12*s} {y-20*s} L{x+28*s} {y} L{x-28*s} {y} L{x-12*s} {y-20*s} L{x-22*s} {y-20*s} Z" fill="{c}"/>'
        f'<path d="M{x} {y-60*s} L{x+9*s} {y-44*s} L{x-9*s} {y-44*s} Z" fill="#f4f7ff"/><path d="M{x-12*s} {y-20*s} L{x+12*s} {y-20*s} L{x+6*s} {y-14*s} L{x-6*s} {y-14*s} Z" fill="#f4f7ff" opacity="0.8"/>'
        f'<rect x="{x-3*s}" y="{y}" width="{6*s}" height="{8*s}" fill="#4a3424"/>')
for x, y, s in [(30, 600, 0.9), (95, 588, 0.7), (470, 598, 0.95), (420, 590, 0.6), (250, 600, 0.55), (300, 596, 0.6)]:
    pine(x, y, s, '#2a5a46')
def house(x, y, w, h, wall, roof_h=34, door=True, wreath=False, cat=False):
    add(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{wall}"/>')
    add(f'<path d="M{x-8} {y} L{x+w/2} {y-roof_h} L{x+w+8} {y} Z" fill="#5a3a2c"/><path d="M{x-10} {y+2} L{x+w/2} {y-roof_h-4} L{x+w+10} {y+2} L{x+w+4} {y+6} L{x+w/2} {y-roof_h+4} L{x-4} {y+6} Z" fill="#f4f7ff"/>')
    add(f'<rect x="{x+w*0.7}" y="{y-roof_h+4}" width="9" height="18" fill="#7a4a36"/><rect x="{x+w*0.7-2}" y="{y-roof_h+2}" width="13" height="5" fill="#f4f7ff"/>')
    wy = y + 14
    for wx in ([x + 10, x + w - 30] if w > 70 else [x + w/2 - 10]):
        add(f'<rect x="{wx-4}" y="{wy-4}" width="28" height="28" fill="url(#glow)"/><rect x="{wx}" y="{wy}" width="20" height="20" fill="#ffd36b"/><path d="M{wx+10} {wy}V{wy+20}M{wx} {wy+10}H{wx+20}" stroke="{wall}" stroke-width="2.5"/>')
    if cat:  # the ship's cat, sitting in the left window
        cx, cy = x + 12, wy + 9
        add(f'<path d="M{cx} {cy+11} h12 v-6 l-2 -4 v-3 l-2 2 h-4 l-2 -2 v3 l-2 4 Z" fill="#3b2316"/>')
    if door:
        add(f'<rect x="{x+w/2-9}" y="{y+h-26}" width="18" height="26" fill="#6e3b2a"/><circle cx="{x+w/2+5}" cy="{y+h-13}" r="1.6" fill="#ffd36b"/>')
    if wreath:
        add(f'<circle cx="{x+w/2}" cy="{y+h-34}" r="7" fill="none" stroke="#2f7d3b" stroke-width="4"/><circle cx="{x+w/2}" cy="{y+h-28}" r="2" fill="#d23a2f"/>')
    add(f'<path d="M{x-4} {y+h} h{w+8} v6 h-{w+8} Z" fill="#f4f7ff"/>')
# lights strung between houses
def lights(x1, y1, x2, y2):
    add(f'<path d="M{x1} {y1} Q{(x1+x2)/2} {max(y1,y2)+18} {x2} {y2}" stroke="#2b2b2b" stroke-width="1.2" fill="none"/>')
    cols = ['#ff5a4f', '#ffd36b', '#6fd0ff', '#7be08a', '#ff8ad0']
    for i in range(1, 8):
        t = i / 8; xx = (1-t)**2*x1 + 2*(1-t)*t*(x1+x2)/2 + t*t*x2; yy = (1-t)**2*y1 + 2*(1-t)*t*(max(y1,y2)+18) + t*t*y2
        add(f'<circle cx="{xx:.1f}" cy="{yy+3:.1f}" r="3" fill="{cols[i % 5]}"/>')
house(40, 640, 90, 74, '#b8432f', wreath=True)
house(175, 620, 120, 92, '#7a4a8a', cat=True)
house(345, 645, 100, 70, '#2f6f6a', wreath=True)
lights(130, 650, 175, 640); lights(295, 640, 345, 652)
# foreground snow and a snowman
add('<path d="M0 710 C100 690 220 705 300 712 C380 700 450 696 500 704 L500 800 L0 800 Z" fill="url(#snow)"/>')
add('<circle cx="460" cy="748" r="20" fill="#f4f7ff"/><circle cx="460" cy="718" r="14" fill="#f4f7ff"/><circle cx="455" cy="715" r="1.6" fill="#222"/><circle cx="465" cy="715" r="1.6" fill="#222"/>'
    '<path d="M460 719 l9 3 l-9 1 Z" fill="#ff8a2c"/><path d="M447 728 h26 v4 h-26 Z" fill="#d23a2f"/><path d="M447 704 h26 v4 h-26 Z M451 690 h18 v14 h-18 Z" fill="#222"/>')
pine(20, 780, 1.1); pine(110, 790, 0.8)
# falling snow
for _ in range(90):
    add(f'<circle cx="{r.uniform(0, W):.1f}" cy="{r.uniform(0, H):.1f}" r="{r.choice([1, 1.4, 2, 2.6])}" fill="#ffffff" opacity="{r.uniform(0.45, 0.9):.2f}"/>')
add('</svg>')
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dist', 'advent', 'scene.svg')
open(path, 'w').write(''.join(out))
print('wrote', path, len(''.join(out)), 'bytes')
