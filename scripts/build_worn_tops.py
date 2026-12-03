"""Recolour the actual garment pixels in every fish pose, leaving limbs intact."""
from pathlib import Path
from PIL import Image, ImageDraw
import math

ART = Path(__file__).resolve().parents[1] / 'game' / 'art'
OUT = ART / 'worn-tops-v2'
SCHEMES = {
 'A': {'a-sailor':((52,105,180),(244,248,227),'stripes'), 'a-star':((220,85,114),(255,233,124),'star'),
       'a-cape':((163,61,125),(248,173,103),'cape')},
 'B': {'b-explorer':((172,113,65),(253,211,133),'pockets'), 'b-stripes':((51,110,179),(235,242,220),'stripes'),
       'b-hoodie':((209,87,130),(255,208,193),'hood')},
 'C': {'c-sailor':((54,102,171),(238,245,215),'stripes'), 'c-explorer':((144,103,61),(240,189,117),'pockets'),
       'c-chef-coat':((236,239,216),(171,62,69),'chef')},
}
def get_mask(fish,im):
    w,h=im.size
    mask=Image.new('L',im.size)
    for y in range(h):
        v=y/h
        for x in range(w):
            r,g,b,a=im.getpixel((x,y)); u=x/w
            if a<180:continue
            if fish=='A':
                # Only the clothes at the belly; the tail and side fin are also blue.
                take=.29<u<.91 and .53<v<.84 and (
                    (b>r*1.12 and b>g*1.01) or
                    (.48<u<.78 and .62<v<.78 and r>g*1.13 and g>b*1.4))
            elif fish=='B':
                # Cream vest under the orange torso. Real skin is strongly saturated.
                take=.18<u<.94 and .55<v<.94 and r>89 and g>r*.85 and b<g*.94 and r>b*1.09 and b>65
            else:
                # Coral shirt and pale flower motifs, never the lime hands or face.
                take=.08<u<.97 and .33<v<.86 and r>115 and (
                    (r>g*1.12 and b>g*.65 and b>70 and g>82) or
                    (.44<v and r>g*1.045 and b>g*.64 and b>100 and r>b*1.13 and g>b*1.03))
            if take:mask.putpixel((x,y),255)
    return mask

def overlay(fish,frame,swatch,mask):
    color,accent,kind=swatch
    b=mask.getbbox()
    layer=Image.new('RGBA',frame.size)
    if not b:return layer
    # Keep sprite shading and use contrast for seams, then add a small uniform-specific detail.
    for x,y in ((x,y) for y in range(b[1],b[3]) for x in range(b[0],b[2]) if mask.getpixel((x,y))):
        r,g,blue,_=frame.getpixel((x,y)); l=(.28*r+.55*g+.17*blue-171)*.64
        layer.putpixel((x,y),tuple(max(0,min(255,round(c+l))) for c in color)+(255,))
    x0,y0,x1,y1=b; width=x1-x0;height=y1-y0
    decor=Image.new('RGBA',frame.size);d=ImageDraw.Draw(decor)
    def pt(x,y):return (x0+x*width,y0+y*height)
    def line(points,fill=accent,size=.07):d.line([pt(*p) for p in points],fill=fill,width=max(1,round(height*size)),joint='curve')
    if kind=='stripes':
        for y in [.41,.70]:
            line([(0,y-.27),(.32,y-.02),(.68,y+.08),(1,y-.05)],size=.14)
        line([(.25,.25),(.59,.49),(.83,.28)],size=.08)
    elif kind=='star':
        cx,cy=pt(.62,.53); radius=height*.29
        points=[(cx+math.cos(i*math.pi/5-math.pi/2)*radius*(1 if i%2==0 else .45),cy+math.sin(i*math.pi/5-math.pi/2)*radius*(1 if i%2==0 else .45)) for i in range(10)]
        d.polygon(points,fill=accent,outline=(104,44,67))
    elif kind=='cape':
        line([(.12,.23),(.43,.50),(.66,.54),(.94,.23)],size=.10)
        cx,cy=pt(.66,.54);r=max(2,round(height*.10));d.ellipse((cx-r,cy-r,cx+r,cy+r),fill=accent,outline=(89,49,73))
    elif kind in ('pockets','hood'):
        line([(.62,.16),(.62,.98)],size=.045)
        for x in ([.34,.76] if kind=='pockets' else [.45]):
            d.rounded_rectangle((*pt(x-.10,.51),*pt(x+.13,.76)),radius=2,outline=accent,width=max(1,round(height*.055)))
        if kind=='hood':line([(.39,.19),(.46,.42),(.48,.67)],size=.06)
    else:
        line([(.42,.16),(.64,.44),(.84,.23)],size=.104)
        for x,y in [(.54,.58),(.62,.58),(.55,.75),(.64,.75)]:
            cx,cy=pt(x,y);r=max(1,round(height*.033));d.ellipse((cx-r,cy-r,cx+r,cy+r),fill=accent)
    layer.paste(decor,(0,0),Image.composite(decor.getchannel('A'),Image.new('L',frame.size),mask))
    return layer

def main():
    OUT.mkdir(exist_ok=True)
    for fish,options in SCHEMES.items():
        for action in ('idle','run','jump'):
            frames=Image.open(ART / f'fish_{fish}_{action}.png').convert('RGBA')
            w=frames.width//5
            pieces=[frames.crop((i*w,0,(i+1)*w,frames.height)) for i in range(5)]
            masks=[get_mask(fish,frame) for frame in pieces]
            for item,swatch in options.items():
                strip=Image.new('RGBA',frames.size)
                for i,(piece,mask) in enumerate(zip(pieces,masks)):
                    strip.paste(overlay(fish,piece,swatch,mask),(i*w,0))
                strip.save(OUT / f'{item}-{action}.png',optimize=True)
if __name__=='__main__':
    main()
