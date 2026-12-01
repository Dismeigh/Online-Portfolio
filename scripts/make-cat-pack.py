"""Makes the emoji and sticker pack of Pluto, the ship's cat and sticker pack (dist/cat/pack). Run: python3 scripts/make-cat-pack.py
Same pixel sprites as the footer cat in dist/app.js."""
import os, zipfile
from PIL import Image
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dist', 'cat', 'pack')
COL={'o':'#7a808c','d':'#6b707c','w':'#f3f1ec','p':'#eaa2a8','e':'#141416','s':'#cfccc4','-':'#3f434b','R':'#d23a2f','W':'#f4efe4','Y':'#e3a92b','P':'#ec7fa0','h':'#e0465a','k':'#14110f','z':'#efe6d2'}
SIT=['.........o...o..', '........opo.opo.', '........ooowooo.', '.......ooeowoeoo', '.......oowwpwwoo', '........owwwwwo.', '....ooooooowwwo.', '...ooddooddwwwo.', '..oooddooowwwoo.', 'o.ooooooooowwwo.', 'o.ooooooooowwwo.', '.oooooooooowwwo.', '..ww.ww...ww.ww.']
WALK=['...............o...o..', 'o.............opo.opo.', 'o.............ooooooo.', 'o............oooooeoow', '.o...........oooooowwp', '..oooooooooooooooooww.', '..ooddooddoooooww.....', '..oooddooooooowww.....', '...ooooooooooowww.....', '...oooooowwwwwww......', '..oo.oo......ww.ww....', '..oo..oo....ww...ww...', '..ww...ww...ww....ww..']
SLEEP=['..........o...o.', '.........opo.opo', '...ooooooooowooo', '..ooddoooo--w--o', '.oooooooooowpwwo', 'oooooooooowwwwww', '.ooooooooowwwww.']
SWAT=['.........o...o.......', '........opo.opo...ww.', '........ooooooo..wwww', '.......oooooeoowwwwp.', '.......oooooowwpwws..', '........ooooowwwws...', '....ooooooooowwws....', '...ooddooddwwwo......', '..oooddooowwwoo......', 'o.ooooooooowwwo......', 'o.ooooooooowwwo......', '.oooooooooowwwo......', '..ww.ww...ww.........']
PEEK=['..o.....o...', '..op...po...', '..oooowooo..', '.oeoowooeo..', '.ooowpwooo..', '..owwwwwo...', 'ww.......ww.']
PARTY=['..Y..', '..P..', '.PYP.', 'PYPYP']; SANTA=['....W', '..RR.', '.RRR.', 'WWWWW']
HEART=['.h.h.', 'hhhhh', 'hhhhh', '.hhh.', '..h..']
ZZ=['zzz.', '..z.', '.z..', 'zzz.']
def grid(rows, extras=()):
    # extras: list of (pattern, dx, dy); returns dict of (x,y)->color, normalised to start at 0,0
    pts={}
    for y,row in enumerate(rows):
        for x,c in enumerate(row):
            if c in COL: pts[(x,y)]=COL[c]
    for pat,dx,dy in extras:
        for y,row in enumerate(pat):
            for x,c in enumerate(row):
                if c in COL: pts[(x+dx,y+dy)]=COL[c]
    xs=[p[0] for p in pts]; ys=[p[1] for p in pts]; mnx,mny=min(xs),min(ys)
    return {(x-mnx,y-mny):c for (x,y),c in pts.items()}, max(xs)-mnx+1, max(ys)-mny+1
POSES={
 'cat_sit': grid(SIT), 'cat_walk': grid(WALK), 'cat_nap': grid(SLEEP,[(ZZ,12,-5)]), 'cat_swat': grid(SWAT), 'cat_peek': grid(PEEK),
 'cat_party': grid(SIT,[(PARTY,9,-3)]), 'cat_santa': grid(SIT,[(SANTA,9,-3)]), 'cat_love': grid(SIT,[(HEART,1,0)]),
}
def render(pts,w,h,size,pad):
    scale=max(1,int((size-2*pad)/max(w,h)))
    img=Image.new('RGBA',(size,size),(0,0,0,0))
    ox=(size-w*scale)//2; oy=(size-h*scale)//2
    px=img.load()
    for (x,y),c in pts.items():
        r,g,b=int(c[1:3],16),int(c[3:5],16),int(c[5:7],16)
        for i in range(scale):
            for j in range(scale): px[ox+x*scale+i, oy+y*scale+j]=(r,g,b,255)
    return img
for d in ['emoji','sticker']: os.makedirs(f'{OUT}/{d}',exist_ok=True)
for name,(pts,w,h) in POSES.items():
    render(pts,w,h,128,6).save(f'{OUT}/emoji/{name}.png', optimize=True)
    render(pts,w,h,320,16).save(f'{OUT}/sticker/{name}.png', optimize=True)
with zipfile.ZipFile(f'{OUT}/ship-cat-pack.zip','w',zipfile.ZIP_DEFLATED) as z:
    for d in ['emoji','sticker']:
        for name in POSES: z.write(f'{OUT}/{d}/{name}.png', f'ship-cat-pack/{d}/{name}.png')
    z.writestr('ship-cat-pack/README.txt', 'The ship\'s cat from denizen-dismeigh.com\n\nemoji/   128 x 128, for Discord emoji (Server Settings > Emoji > Upload Emoji)\nsticker/ 320 x 320, for Discord stickers (Server Settings > Stickers > Upload Sticker)\n\nFree to use in your own server and posts. Please don\'t sell them.\n')
print(sorted(os.listdir(f'{OUT}/emoji')), os.path.getsize(f'{OUT}/ship-cat-pack.zip'))
