"""Draw the wardrobe's fittings on the same five frames used by each fish."""
from pathlib import Path
from PIL import Image, ImageDraw

ART=Path(__file__).resolve().parents[1]/'game'/'art'
OUT=ART/'worn-accessories-v3'
ITEMS={'A':('a-bow','a-bag','a-balloon','a-snorkel'),'B':('b-monocle','b-scarf','b-necklace'),'C':('c-goggles','c-camera','c-ring')}
# Each row is (left eye x, right eye x, eye y, near fin x, near fin y, neck x, neck y)
# in the order the existing idle, run and jump sprites are drawn.
LANDMARKS={
'A':{
'idle':[(.53,.77,.18,.25,.69,.62,.58),(.56,.79,.18,.24,.69,.62,.59),(.58,.80,.18,.24,.71,.64,.59),(.54,.79,.18,.25,.70,.63,.59),(.53,.78,.18,.25,.69,.62,.58)],
'run':[(.66,.84,.19,.27,.62,.64,.60),(.64,.83,.15,.27,.55,.64,.57),(.67,.86,.19,.27,.66,.63,.62),(.62,.81,.15,.28,.57,.61,.57),(.56,.77,.17,.23,.59,.57,.59)],
'jump':[(.54,.76,.30,.29,.73,.58,.68),(.67,.86,.22,.30,.64,.66,.64),(.65,.86,.18,.11,.40,.62,.60),(.61,.81,.21,.22,.64,.57,.62),(.57,.76,.31,.29,.75,.61,.70)]},
'B':{
'idle':[(.70,.88,.43,.34,.84,.63,.75),(.70,.89,.43,.35,.84,.64,.75),(.71,.89,.45,.33,.84,.66,.76),(.70,.88,.43,.34,.84,.63,.75),(.70,.88,.43,.34,.84,.63,.75)],
'run':[(.70,.87,.40,.36,.79,.66,.72),(.70,.87,.40,.40,.73,.65,.71),(.72,.89,.41,.36,.80,.65,.73),(.70,.89,.40,.36,.79,.65,.72),(.72,.88,.40,.36,.79,.66,.72)],
'jump':[(.70,.88,.46,.35,.82,.65,.76),(.72,.90,.38,.32,.69,.65,.70),(.71,.91,.43,.30,.70,.65,.73),(.69,.86,.35,.35,.70,.64,.66),(.70,.89,.47,.34,.83,.65,.77)]},
'C':{
'idle':[(.55,.69,.23,.16,.70,.59,.54),(.58,.70,.24,.17,.69,.60,.55),(.60,.73,.24,.17,.69,.61,.56),(.56,.70,.23,.16,.70,.59,.54),(.55,.69,.23,.16,.70,.59,.54)],
'run':[(.60,.74,.26,.17,.58,.58,.53),(.60,.74,.24,.18,.60,.59,.51),(.63,.76,.26,.15,.49,.60,.53),(.59,.73,.24,.17,.61,.58,.52),(.60,.74,.24,.18,.59,.59,.52)],
'jump':[(.61,.75,.27,.15,.73,.58,.57),(.61,.74,.25,.10,.45,.59,.52),(.61,.75,.25,.13,.45,.59,.52),(.62,.75,.26,.13,.45,.59,.54),(.58,.71,.33,.14,.77,.58,.62)]},
}
INK='#243243'
def draw(item,w,h,pose,padx,pady):
    lx,rx,ey,fx,fy,nx,ny=pose
    q=3
    im=Image.new('RGBA',((w+2*padx)*q,(h+pady)*q))
    d=ImageDraw.Draw(im)
    def pt(x,y):return ((x+padx)*q,(y+pady)*q)
    def line(pts,c,s=2):d.line([pt(*p) for p in pts],fill=c,width=max(1,round(s*q)),joint='curve')
    def ellipse(x,y,ww,hh,c,edge=None,s=1.3):
        d.ellipse((*pt(x-ww/2,y-hh/2),*pt(x+ww/2,y+hh/2)),fill=c,outline=edge,width=max(1,round(s*q)))
    def box(x,y,ww,hh,c,edge=INK,r=3):
        d.rounded_rectangle((*pt(x,y),*pt(x+ww,y+hh)),radius=round(r*q),fill=c,outline=edge,width=round(1.4*q))
    def poly(pts,c,edge=INK):
        d.polygon([pt(*p) for p in pts],fill=c)
        if edge:line(pts+[pts[0]],edge,1.5)
    def bez(a,b,c,n=20):
        return [((1-t)**2*a[0]+2*(1-t)*t*b[0]+t*t*c[0],(1-t)**2*a[1]+2*(1-t)*t*b[1]+t*t*c[1]) for t in (i/n for i in range(n+1))]
    E1,E2,Y,F,G,X,N=lx*w,rx*w,ey*h,fx*w,fy*h,nx*w,ny*h
    if item in ('a-snorkel','c-goggles','b-monocle'):
        mono=item=='b-monocle'
        size=(.23 if item=='a-snorkel' else .18)*w
        thick=2.4 if mono else 3.7
        edge='#563b21' if mono else '#213746'
        rim='#f4bd52' if mono or item=='c-goggles' else '#5dc9e8'
        if not mono:
            line([(E1-size*.45,Y+1),(E2+size*.42,Y+1)],edge,6)
            line([(E1-size*.45,Y+1),(E2+size*.42,Y+1)],rim,3)
        if item=='a-snorkel':
            hose=bez((E2+size*.20,Y+size*.39),(E2+size*.91,Y+size*1.00),(E2+size*.78,Y-size*.20))+[(E2+size*.69,Y-size*.95)]
            line(hose,edge,6.2);line(hose,'#f9d260',3.9)
        if mono:
            string=bez((E1+size*.41,Y+size*.18),(E1+size*.24,Y+size*.99),(X+size*.13,N+size*.11))
            line(string,'#80562f',2.6);line(string,'#f3bb5e',1.1)
        for x in [E1] if mono else [E1,E2]:
            ellipse(x,Y,size,size*.90,(142,224,239,44),edge,thick)
            ellipse(x,Y,size-3,size*.90-3,None,rim,1.5)
            line([(x-size*.25,Y-size*.12),(x-size*.12,Y-size*.24)],'#effaff',1.5)
    if item=='a-bow':
        u=w*.145
        poly([(X,N),(X-u,N-u*.47),(X-u,N+u*.49)],'#f47d61')
        poly([(X,N),(X+u,N-u*.47),(X+u,N+u*.49)],'#f47d61')
        ellipse(X,N,u*.58,u*.69,'#fa9e7c',INK,1.4)
    if item in ('a-bag','c-camera'):
        camera=item=='c-camera'
        xx=X+(.08*w if camera else -.12*w); yy=N+(.15*h if camera else .18*h)
        path=bez((X-w*.24,N-h*.11),(xx-w*.10,yy-h*.12),(xx,yy))
        if camera:path+=bez((xx,yy),(xx+w*.10,yy-h*.10),(X+w*.20,N-h*.10))
        line(path,INK,5);line(path,'#edbd74',2.7)
        if camera:
            u=w*.22
            box(xx-u*.5,yy-u*.3,u,u*.62,'#627694')
            box(xx-u*.43,yy-u*.41,u*.31,u*.22,'#b0b9cb',r=1.5)
            ellipse(xx+u*.09,yy,u*.50,u*.50,'#324960',INK)
            ellipse(xx+u*.09,yy,u*.28,u*.28,'#81c6d8',INK)
            ellipse(xx+u*.06,yy-u*.04,u*.075,u*.075,'#e5f3e7')
        else:
            u=w*.22
            ellipse(xx,yy,u,u*.82,'#f4be90',INK)
            for j in [-.25,0,.25]:line([(xx+j*u,yy-u*.28),(xx+j*u*.35,yy+u*.31)],'#ba7958',1)
    if item=='a-balloon':
        bx=F-w*.22;by=G-h*.64;u=w*.29
        line(bez((bx,by+u*.62),(F+w*.12,G-h*.33),(F,G)),INK,2.1)
        line(bez((bx,by+u*.62),(F+w*.12,G-h*.33),(F,G)),'#f7c079',.88)
        poly([(bx,by+u*.43),(bx-u*.13,by+u*.66),(bx+u*.13,by+u*.66)],'#d76da3')
        ellipse(bx,by,u,u*1.14,'#eb93bf',INK,1.7)
        ellipse(bx-u*.16,by-u*.22,u*.24,u*.13,'#fff0ef')
        ellipse(F,G,w*.066,w*.051,'#ffe373',INK,1.05)
    if item in ('b-scarf','b-necklace'):
        path=bez((X-w*.32,N-h*.105),(X-w*.10,N+h*.23),(X+w*.31,N-h*.02))
        if item=='b-scarf':
            xx,yy=path[12]
            poly([(xx,yy),(xx+8,yy),(xx+9,yy+h*.14),(xx+1,yy+h*.155)],'#ee7890')
            line(path,INK,10);line(path,'#ea8da1',7)
            for i in [4,8,13,16]:
                x,y=path[i];line([(x,y-2.5),(x+1,y+2.5)],'#bc5979',1.4)
        else:
            line(path,'#72502d',2.0)
            for idx,(x,y) in enumerate(path[::2]):
                u=5.5 if idx%2 else 4.5
                ellipse(x,y,u,u,'#f4ce82','#674838',.85)
            xx,yy=path[11]
            ellipse(xx,yy+5,12,11,'#ffe5b4','#7e5636',1.3)
            line([(xx-3,yy+2),(xx,yy+9),(xx+3,yy+2)],'#cf955c',1.0)
    if item=='c-ring':
        # Front arc wraps the whole waist; pointed ends disappear into its far side.
        path=bez((X-w*.415,N+h*.085),(X-w*.13,N+h*.335),(X+w*.345,N+h*.10),32)
        line(path,INK,16);line(path,'#fff1c7',12.5)
        for l,r in [(2,6),(13,18),(25,30)]:line(path[l:r],'#e87862',12.1)
        line(path[6:12],'#fff8dd',2)
    return im.resize((w+2*padx,h+pady),Image.Resampling.LANCZOS)

def main():
    OUT.mkdir(exist_ok=True)
    for fish,items in ITEMS.items():
        for action,poses in LANDMARKS[fish].items():
            image=Image.open(ART/f'fish_{fish}_{action}.png')
            w,h=image.width//5,image.height
            padx,pady=w//2,h//2
            fw=w+2*padx
            for item in items:
                strip=Image.new('RGBA',(5*fw,h+pady))
                for i,pose in enumerate(poses):strip.paste(draw(item,w,h,pose,padx,pady),(i*fw,0))
                strip.save(OUT/f'{item}-{action}.png',optimize=True)
if __name__=='__main__':main()
