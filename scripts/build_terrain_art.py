"""Bake tile-aligned, transparent terrain art. Run with Python and Pillow."""
from math import cos, sin, pi
from pathlib import Path
import random
import re
from PIL import Image, ImageColor, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'game/art/terrain-v1'
TILE = int(re.search(r'export const TILE = (\d+)', (ROOT / 'game/engine.mjs').read_text())[1])
SCALE = 3
SIZE = TILE * SCALE
OUT.mkdir(exist_ok=True)
PALETTES = {
    # body, lit stone, dark seam, cap light, cap shade
    'reef': ('#476888', '#91afb9', '#233f59', '#d3e890', '#679561'),
    'sand': ('#bf8e65', '#efd1a0', '#745343', '#fff0bb', '#bd8e53'),
    'coral': ('#615985', '#a4a3c1', '#393b59', '#d4e5a1', '#729680'),
    'deep': ('#334c6a', '#748ca1', '#172c49', '#b8d2ab', '#426c70'),
    'ice': ('#417ca0', '#a2cfde', '#265474', '#def5f5', '#72b8d0'),
}


def blend(a, b, amount):
    a, b = ImageColor.getrgb(a), ImageColor.getrgb(b)
    return tuple(round(x + (y - x) * amount) for x, y in zip(a, b))


def smooth_polygon(points, softness=.28):
    """Round each corner with a sampled quadratic curve."""
    def mix(a, b, t):
        return tuple(x + (y - x) * t for x, y in zip(a, b))
    result = []
    for i, center in enumerate(points):
        start = mix(center, points[i - 1], softness)
        end = mix(center, points[(i + 1) % len(points)], softness)
        for step in range(9):
            t = step / 8
            result.append(mix(mix(start, center, t), mix(center, end, t), t))
    return result


def texture(image, seed):
    rng = random.Random(seed)
    pixels = image.load()
    for y in range(image.height):
        for x in range(image.width):
            r, g, b, a = pixels[x, y]
            if a:
                grain = rng.choices((-8, -4, 0, 4, 9), (1, 2, 4, 2, 1))[0]
                if y % 5 == x % 5:
                    grain += 2
                pixels[x, y] = (*(min(255, max(0, c + grain)) for c in (r, g, b)), a)
    return image


def rock_surface(palette):
    body, light, seam, _, _ = palette
    width, height = 4 * SIZE, 2 * SIZE
    image = Image.new('RGBA', (width, height), seam)
    draw = ImageDraw.Draw(image)
    rng = random.Random(153)
    row_bounds = [0, .19, .48, .70, 1]
    for row in range(4):
        count = (7, 9, 8, 6)[row]
        boundaries = [round(i * width / count + rng.uniform(-.12, .12) * SIZE) for i in range(count)]
        boundaries.append(boundaries[0] + width)
        for i in range(count):
            x0, x1 = boundaries[i:i+2]
            y = row_bounds[row] * height
            w, h = x1 - x0, (row_bounds[row+1]-row_bounds[row])*height
            dip = rng.uniform(-.19, .20) * h
            lean = rng.uniform(-.15,.15)
            shade = rng.uniform(.08, .55)
            for ox in (-width, 0, width):
                for oy in (-height, 0, height):
                    x, top = x0 + ox, y + oy
                    def shape(points):
                        return smooth_polygon([(x + u*w, top + v*h) for u, v in points])
                    draw.polygon(shape([(.02,.13),(.38+lean,dip/h),(.84,.09-lean),(.98,.38),(.89,.83+lean),(.47-lean,.99),(.1,.89),(-.01,.52)]),
                                 fill=blend(body, light, shade))
                    draw.polygon(shape([(.09,.18),(.36,.1+dip/h),(.75,.12),(.84,.29),(.53,.24),(.25,.43),(.12,.55)]),
                                 fill=blend(body, light, min(shade+.26, .94)))
                    draw.polygon(shape([(.16,.73),(.47,.83),(.82,.57),(.87,.78),(.47,.95),(.21,.85)]),
                                 fill=blend(body, seam, .23))
                    for u,v,s in ((.31,.53,.013),(.58,.46,.022),(.68,.57,.012)):
                        px, py = x+w*u, top+h*v
                        draw.ellipse((px,py,px+w*s*2,py+h*s*2),fill=blend(body,light,min(shade+.26,.95)))
    return texture(image, 17)


def surface_cap(palette, theme):
    _, _, seam, light, shade = palette
    width, height = 4*SIZE, round(SIZE*.43)
    image = Image.new('RGBA', (width, height))
    draw = ImageDraw.Draw(image)
    rng = random.Random(19)
    if theme in ('sand', 'ice'):
        draw.rectangle((0, 0, width, height*.43), fill=light)
        for x in range(0, width, SIZE//6):
            tip = rng.randint(height//2, height-2)
            draw.polygon(smooth_polygon([(x,0),(x+SIZE*.19,1),(x+SIZE*.13,tip),(x+SIZE*.06,tip-2)]),fill=shade)
        draw.line((0,1,width,1),fill=seam,width=3)
    else:
        draw.rectangle((0, 0, width, height*.22), fill=shade)
        step = SIZE//9
        tips = [rng.randint(height//2, height-1) for _ in range(width//step)]
        for index in range(-1, len(tips)+1):
            x, tip = index*step, tips[index%len(tips)]
            draw.polygon(smooth_polygon([(x,1),(x+step*1.6,1),(x+step*.94,tip),(x+step*.38,tip-3)]),fill=shade)
            draw.polygon(smooth_polygon([(x+1,1),(x+step*1.43,1),(x+step*.8,tip*.68),(x+step*.38,tip*.67)]),fill=light)
        draw.line((0,1,width,1),fill=seam,width=3)
    return texture(image, 21)


def platform(rock, cap, tiles, rows, kind='flat'):
    w, h = tiles*SIZE, rows*SIZE
    result = Image.new('RGBA', (w, h))
    for y in range(0,h,rock.height):
        for x in range(0,w,rock.width):
            result.paste(rock,(x,y))
    mask = Image.new('L',(w,h))
    draw = ImageDraw.Draw(mask)
    if kind.startswith('slope'):
        points = [(0,h-1),(w-1,0),(w-1,h-1)]
        if kind == 'slope-down':
            points = [(w-1-x,y) for x,y in points]
        draw.polygon(points, fill=255)
        for x in range(w):
            y = (h-1)*(1-x/(w-1)) if kind=='slope-up' else (h-1)*x/(w-1)
            strip = cap.crop((x%cap.width,0,x%cap.width+1,cap.height))
            result.paste(strip,(x,round(y)),strip)
    else:
        radius = round(SIZE * (.25 if kind=='stone' else .10))
        draw.rounded_rectangle((0,0,w-1,h-1),radius=radius,fill=255)
        if kind == 'inner':
            draw.rectangle((0,0,SIZE-1,SIZE-1),fill=0)
        if kind == 'outer':
            draw.rectangle((SIZE,SIZE,w-1,h-1),fill=0)
        for x in range(0,w,cap.width):
            result.paste(cap,(x,0),cap)
        if kind=='inner':
            result.paste(cap.crop((0,0,SIZE,cap.height)),(0,SIZE),cap.crop((0,0,SIZE,cap.height)))
    result.putalpha(mask)
    return result


for theme, palette in PALETTES.items():
    rock, cap = rock_surface(palette), surface_cap(palette, theme)
    rock.save(OUT / f'{theme}-body.png', optimize=True)
    cap.save(OUT / f'{theme}-top.png', optimize=True)
    platform(rock, cap, 1, 1, 'stone').save(OUT / f'{theme}-stone.png', optimize=True)

# Standalone modules for export / reuse in layouts and future art, using the same grid.
rock = Image.open(OUT/'reef-body.png')
cap = Image.open(OUT/'reef-top.png')
modules = [('long',8,1,'flat'),('medium',4,1,'flat'),('short',2,1,'flat'),('tall',2,3,'flat'),
           ('inner-corner',2,2,'inner'),('outer-corner',2,2,'outer'),
           ('slope-up',2,1,'slope-up'),('slope-down',2,1,'slope-down')]
# One transparent atlas with each sample at an integer tile coordinate.
atlas = Image.new('RGBA',(16*SIZE,8*SIZE))
slots = [(0,0),(9,0),(14,0),(0,2),(3,2),(6,2),(9,2),(12,2)]
for (_,w,h,kind),(x,y) in zip(modules,slots):
    atlas.paste(platform(rock,cap,w,h,kind),(x*SIZE,y*SIZE))
for x, y, box in [(9,4,(0,0,SIZE,SIZE)),(11,4,(0,SIZE,SIZE,SIZE*2)),(13,4,(0,0,SIZE,cap.height))]:
    piece = cap.crop(box) if x == 13 else rock.crop(box)
    if x != 13:
        edge = ImageDraw.Draw(piece)
        edge.line((1 if x == 9 else SIZE-2,0,1 if x == 9 else SIZE-2,SIZE),fill=PALETTES['reef'][2],width=5)
    atlas.paste(piece,(x*SIZE,y*SIZE))
bottom = rock.crop((0,0,SIZE,SIZE))
ImageDraw.Draw(bottom).line((0,SIZE-2,SIZE,SIZE-2),fill=PALETTES['reef'][2],width=5)
atlas.paste(bottom,(15*SIZE,4*SIZE))
atlas.save(OUT/'reef-modules.png', optimize=True)

# Repeatable deck board, with grain marks and compressed, dark lower edges.
wood = Image.new('RGBA',(SIZE,SIZE))
draw = ImageDraw.Draw(wood)
draw.rounded_rectangle((0,0,SIZE-1,SIZE-1),radius=round(SIZE*.09),fill='#725044')
draw.rounded_rectangle((4,3,SIZE-5,SIZE-8),radius=round(SIZE*.08),fill='#b78359')
draw.rounded_rectangle((5,4,SIZE-6,SIZE*.72),radius=round(SIZE*.07),fill='#d4a775')
draw.line([(9,13),(SIZE*.4,10),(SIZE*.76,13),(SIZE-10,10)],fill='#f3cf9a',width=5)
draw.line([(11,SIZE*.51),(SIZE*.33,SIZE*.44),(SIZE*.63,SIZE*.50),(SIZE-14,SIZE*.40)],fill='#9a694e',width=3)
draw.ellipse((SIZE*.43,SIZE*.38,SIZE*.58,SIZE*.54),outline='#9a694e',width=3)
draw.line([(10,SIZE*.72),(SIZE*.44,SIZE*.68),(SIZE-11,SIZE*.72)],fill='#bf8b63',width=3)
texture(wood,9).save(OUT/'wood-board.png', optimize=True)

# A single soft wave, repeated and animated inside the existing current rectangle.
wave = Image.new('RGBA',(2*SIZE,SIZE))
draw = ImageDraw.Draw(wave)
points = [(3,SIZE*.57),(SIZE*.31,SIZE*.49),(SIZE*.58,SIZE*.32),(SIZE*.82,SIZE*.34),
          (SIZE*1.13,SIZE*.56),(SIZE*1.42,SIZE*.67),(SIZE*1.66,SIZE*.55),(SIZE*1.96,SIZE*.42)]
draw.line(points,fill='#51afc97d',width=round(SIZE*.13),joint='curve')
draw.line(points,fill='#dbf9e9af',width=round(SIZE*.058),joint='curve')
wave.save(OUT/'current-wave.png', optimize=True)

# Small, transparent coral and star marks for the rock face.
decal = Image.new('RGBA',(SIZE,SIZE))
draw = ImageDraw.Draw(decal)
for branch in [[(.47,.89),(.44,.62),(.54,.40),(.54,.14)],[(.44,.62),(.26,.52),(.21,.29)],
               [(.51,.48),(.71,.34),(.78,.19)],[(.48,.77),(.75,.60),(.82,.44)]]:
    points = [(x*SIZE,y*SIZE) for x,y in branch]
    draw.line(points,fill='#805575',width=round(SIZE*.13),joint='curve')
    draw.line(points,fill='#d89aa7',width=round(SIZE*.083),joint='curve')
    x,y=points[-1]
    r=SIZE*.037
    draw.ellipse((x-r,y-r,x+r,y+r),fill='#e0a3ae')
texture(decal,12).save(OUT/'coral-decal.png', optimize=True)

star = Image.new('RGBA',(SIZE,SIZE))
points = [((.5+radius*cos(i*pi/5-pi/2))*SIZE,(.5+radius*sin(i*pi/5-pi/2))*SIZE)
          for i in range(10) for radius in [0.46 if i%2==0 else 0.22]]
draw = ImageDraw.Draw(star)
draw.polygon(smooth_polygon(points,.33),fill='#a86567')
points = [(.5*SIZE+(x-.5*SIZE)*.81,.5*SIZE+(y-.5*SIZE)*.81) for x,y in points]
draw.polygon(smooth_polygon(points,.4),fill='#e9a28c')
draw.ellipse((SIZE*.38,SIZE*.43,SIZE*.46,SIZE*.51),fill='#f5c1a0')
draw.ellipse((SIZE*.54,SIZE*.48,SIZE*.60,SIZE*.54),fill='#f5c1a0')
texture(star,15).save(OUT/'star-decal.png', optimize=True)
