"""Pixel icons for the installed app's shortcuts (press and hold the app icon). Run: python3 scripts/make-shortcut-icons.py"""
import os
from PIL import Image, ImageDraw
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dist', 'assets', 'shortcuts')
C = {'k': (20, 17, 15), 'w': (239, 230, 210), 'y': (227, 169, 43), 'r': (210, 58, 47), 'R': (150, 30, 25), 'b': (58, 100, 200), 'g': (63, 143, 140), 'o': (201, 119, 47), 'p': (229, 138, 155), 's': (143, 79, 29), 'e': (20, 17, 15)}
ICONS = {
  'live': ['............', '.wwwwwwwwww.', '.wkkkkkkkkw.', '.wkkrrkkkkw.', '.wkrrrrkkkw.', '.wkrrrrkkkw.', '.wkkrrkkkkw.', '.wkkkkkkkkw.', '.wwwwwwwwww.', '....wwww....', '...wwwwww...', '............'],
  'schedule': ['............', '..y......y..', '.rryrrrryrr.', '.rrrrrrrrrr.', '.wwwwwwwwww.', '.wkwkwkwkww.', '.wwwwwwwwww.', '.wkwkwyywkw.', '.wwwwwyywww.', '.wkwkwkwkww.', '.wwwwwwwwww.', '............'],
  'log': ['............', '.bbbbb.bbbb.', '.bwwww.wwwb.', '.bwkkw.wkkb.', '.bwwww.wwwb.', '.bwkkw.wkkb.', '.bwwww.wwwb.', '.bwkkw.wkkb.', '.bwwww.wwwb.', '.bbbbbybbbb.', '......y.....', '............'],
  'arcade': ['............', '.....rr.....', '....rrrr....', '....rrrr....', '.....rr.....', '.....kk.....', '.....kk.....', '..gggggggg..', '.gggggggggg.', '.gyyggggrrg.', '.gggggggggg.', '............'],
  'cat': ['............', '.......o..o.', '.......oooo.', '......oeooe.', '......ooopo.', '...oooooooo.', '..oossossoo.', 'o.ooooooowo.', 'o.ooooooowo.', '.oo.oo.oo.o.', '............', '............'],
}
os.makedirs(OUT, exist_ok=True)
for name, rows in ICONS.items():
    img = Image.new('RGBA', (96, 96), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    d.rounded_rectangle((0, 0, 95, 95), radius=18, fill=C['k'], outline=C['y'], width=4)
    S, ox, oy = 6, 12, 12
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch in C: d.rectangle((ox + x * S, oy + y * S, ox + x * S + S - 1, oy + y * S + S - 1), fill=C[ch])
    img.save(os.path.join(OUT, f'{name}.png'), optimize=True)
print('wrote', sorted(os.listdir(OUT)))
