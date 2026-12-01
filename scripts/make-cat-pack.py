"""Makes the emoji and sticker pack of Pluto, the ship's cat and sticker pack (dist/cat/pack). Run: python3 scripts/make-cat-pack.py
Same pixel sprites as the footer cat in dist/app.js."""
import os, zipfile
from PIL import Image
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dist', 'cat', 'pack')
COL={'o':'#7a808c','d':'#6b707c','w':'#f3f1ec','p':'#eaa2a8','e':'#141416','s':'#cfccc4','-':'#3f434b','R':'#d23a2f','W':'#f4efe4','Y':'#e3a92b','P':'#ec7fa0','h':'#e0465a','k':'#14110f','z':'#efe6d2','C':'#b07a45','c':'#8a5a32'}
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
GROOM=['.........o...o...', '........opo.opo..', '........ooowooo..', '.......oo-owo-oow', '.......oowwpwwoww', '........owwpwwww.', '....ooooooowwwww.', '...ooddooddwwwo..', '..oooddooowwwoo..', 'o.ooooooooowwwo..', 'o.ooooooooowwwo..', '.oooooooooowwwo..', '..ww.ww...ww.....']
STRETCH=['o.....................', 'o.....................', '.o.oooo...............', '..oddoooo.............', '..ooddooooo...........', '..ooooooooooo..o...o..', '...oooooooooooopo.opo.', '...oooooooooooooooooo.', '...oo.ooooooooooooeoow', '...oo...oooowoooooowwp', '...oo.oo......oooooww.', '...oo.oo..wwwwwwwwwwww', '...ww.ww..wwwwwwwwwwww']
YAWN=['.........o...o..', '........opo.opo.', '........ooowooo.', '.......oo-owo-oo', '.......oowwpwwoo', '........owpppwo.', '....ooooooowwwo.', '...ooddooddwwwo.', '..oooddooowwwoo.', 'o.ooooooooowwwo.', 'o.ooooooooowwwo.', '.oooooooooowwwo.', '..ww.ww...ww.ww.']
WATCH=['.........o...o.......', '........opo.opo......', '........ooooooo......', '.......oooooeoow.....', '.......oooooowwp.....', '........oooooww......', '....ooooooooowwo.....', '...ooddooddwwwo......', '..oooddooowwwoo......', 'o.ooooooooowwwo......', 'o.ooooooooowwwo......', '.oooooooooowwwo......', '..ww.ww...ww.ww......']
BLEP=[r if i != 5 else '........owwpwwo.' for i, r in enumerate(SIT)]
EXCL=['YY', 'YY', 'YY', '..', 'YY']
QUES=['.YYY.', 'Y...Y', '...Y.', '..Y..', '.....', '..Y..']
GG=['.YYY..YYY', 'Y....Y...', 'Y.YY.Y.YY', 'Y..Y.Y..Y', '.YYY..YYY']
BOX=['cCCCCCCCCCCCCCCc', 'CCCCCCCCCCCCCCCC', 'CCCCCCCcCCCCCCCC', 'CCCCCCCcCCCCCCCC', 'cCCCCCCcCCCCCCCc']
POSES={
 'cat_sit': grid(SIT), 'cat_walk': grid(WALK), 'cat_nap': grid(SLEEP,[(ZZ,12,-5)]), 'cat_swat': grid(SWAT), 'cat_peek': grid(PEEK),
 'cat_groom': grid(GROOM), 'cat_stretch': grid(STRETCH), 'cat_yawn': grid(YAWN), 'cat_watch': grid(WATCH), 'cat_blep': grid(BLEP),
 'cat_hype': grid(SIT,[(EXCL,3,0)]), 'cat_huh': grid(SIT,[(QUES,0,0)]), 'cat_gg': grid(SIT,[(GG,-2,-6)]), 'cat_box': grid(SIT[:9],[(BOX,0,8)]),
 'cat_party': grid(SIT,[(PARTY,9,-3)]), 'cat_santa': grid(SIT,[(SANTA,9,-3)]), 'cat_love': grid(SIT,[(HEART,1,0)]),
}
# Every emoji uses the same pixel size (set by the widest pose), so Pluto is the same size in all of them, and he
# stands on the same floor line (bottom-aligned), like on the site
def render(pts,w,h,size,pad):
    big=max(max(W,H) for _,W,H in POSES.values())
    scale=max(1,int((size-2*pad)/big))
    img=Image.new('RGBA',(size,size),(0,0,0,0))
    floor=size-pad-(size-2*pad-max(H for _,_,H in POSES.values())*scale)//2
    ox=(size-w*scale)//2; oy=max(pad,floor-h*scale)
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
    z.writestr('ship-cat-pack/README.txt', 'Pluto, the ship\'s cat, from denizen-dismeigh.com\n\nemoji/   128 x 128, for Discord emoji (Server Settings > Emoji > Upload Emoji)\nsticker/ 320 x 320, for Discord stickers (Server Settings > Stickers > Upload Sticker)\n\nFree to use in your own server and posts. Please don\'t sell them.\n')
print(sorted(os.listdir(f'{OUT}/emoji')), os.path.getsize(f'{OUT}/ship-cat-pack.zip'))

# Point the diary page at the new files (?v=<fingerprint>), so browsers and the offline cache don't keep showing old ones
import hashlib, re
page=os.path.join(OUT,'..','index.html'); html=open(page,encoding='utf-8').read()
fp=lambda f: hashlib.sha1(open(f,'rb').read()).hexdigest()[:8]
html=re.sub(r'/cat/pack/(emoji|sticker)/([\w-]+)\.png(\?v=\w+)?', lambda m: f'/cat/pack/{m[1]}/{m[2]}.png?v={fp(f"{OUT}/{m[1]}/{m[2]}.png")}', html)
html=re.sub(r'/cat/pack/ship-cat-pack\.zip(\?v=\w+)?', lambda m: f'/cat/pack/ship-cat-pack.zip?v={fp(f"{OUT}/ship-cat-pack.zip")}', html)
open(page,'w',encoding='utf-8').write(html)
