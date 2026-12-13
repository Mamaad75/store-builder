# Draws the starter images of the Sofreh v5 theme (online coffee shop): illustrated coffee bags with Persian labels, brewing tools and
# a hero. Original artwork in the theme's palette (no photo or brand is copied). Needs Pillow with raqm, fonttools and brotli;
# run from the repository root: python3 apps/web/scripts/sofreh-shop-art.py
# Writes apps/web/public/theme-demos/sofreh-shop-*.webp and prints each file's size for packages/shared/src/lib/storage/starter-assets.ts.
import io, math, os, random
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
FONT = ROOT + "/node_modules/.pnpm/@fontsource-variable+vazirmatn@5.3.0/node_modules/@fontsource-variable/vazirmatn/files/vazirmatn-%s-wght-normal.woff2"
OUT = ROOT + "/apps/web/public/theme-demos/"
S = 4  # supersampling
_fonts = {}


def font(sub, weight, size):
    key = (sub, weight)
    if key not in _fonts:
        f = TTFont(FONT % sub)
        f.flavor = None
        f = instancer.instantiateVariableFont(f, {"wght": weight})
        b = io.BytesIO()
        f.save(b)
        _fonts[key] = b.getvalue()
    return ImageFont.truetype(io.BytesIO(_fonts[key]), size * S, layout_engine=ImageFont.Layout.RAQM)


def rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def mix(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


CREAM, PAPER, ESPRESSO, MOCHA, CARAMEL = rgb("#f3e8da"), rgb("#fbf6ef"), rgb("#2b1a12"), rgb("#6b4226"), rgb("#c8874e")


def canvas(w, h, bg=CREAM):
    im = Image.new("RGB", (w * S, h * S), bg)
    d = ImageDraw.Draw(im)
    # a soft lighter centre and a faint pattern of beans
    glow = Image.new("L", im.size, 0)
    ImageDraw.Draw(glow).ellipse([w * S * .12, h * S * .08, w * S * .88, h * S * .84], fill=110)
    im.paste(Image.new("RGB", im.size, PAPER), (0, 0), glow.filter(ImageFilter.GaussianBlur(w * S * .12)))
    rnd = random.Random(w * 7 + h)
    for _ in range(18):
        x, y, r = rnd.uniform(0, w * S), rnd.uniform(0, h * S), rnd.uniform(5, 9) * S
        bean(d, x, y, r, mix(bg, MOCHA, .1), rnd.uniform(0, 180))
    return im, d


def bean(d, x, y, r, fill, angle=0, line=None):
    pts = [(x + r * .62 * math.cos(t) * math.cos(math.radians(angle)) - r * math.sin(t) * math.sin(math.radians(angle)),
            y + r * .62 * math.cos(t) * math.sin(math.radians(angle)) + r * math.sin(t) * math.cos(math.radians(angle))) for t in [i / 40 * 2 * math.pi for i in range(40)]]
    d.polygon(pts, fill=fill)
    a = math.radians(angle)
    crease = [(x + r * .18 * math.sin(t * 3) * math.cos(a) - r * .8 * (t - .5) * 2 * math.sin(a), y + r * .18 * math.sin(t * 3) * math.sin(a) + r * .8 * (t - .5) * 2 * math.cos(a)) for t in [i / 12 for i in range(13)]]
    d.line(crease, fill=line or mix(fill, (0, 0, 0), .35), width=max(2, int(r * .12)))


def shadow(im, box, strength=90):
    m = Image.new("L", im.size, 0)
    ImageDraw.Draw(m).ellipse(box, fill=strength)
    im.paste(Image.new("RGB", im.size, mix(CREAM, ESPRESSO, .55)), (0, 0), m.filter(ImageFilter.GaussianBlur(14 * S)))


def finish(im, w, h, name):
    out = im.resize((w, h), Image.LANCZOS)
    path = OUT + name
    out.save(path, "WEBP", quality=82, method=6)
    print(f'  ["{name}", {os.path.getsize(path)}],')


def bag(name, title, subtitle, body, label, accent, ink, weight="۲۵۰ گرم", notes=""):
    w = h = 480
    im, d = canvas(w, h)
    k = S
    shadow(im, [120 * k, 400 * k, 360 * k, 440 * k])
    d = ImageDraw.Draw(im)
    x0, x1, top, bottom = 140 * k, 340 * k, 70 * k, 420 * k
    # pouch body (slightly wider at the bottom), crimped top band, gusset shading
    d.rounded_rectangle([x0, top + 26 * k, x1, bottom], radius=22 * k, fill=body)
    d.rectangle([x0 + 6 * k, top, x1 - 6 * k, top + 40 * k], fill=mix(body, (0, 0, 0), .22))
    for i in range(16):
        zx = x0 + 6 * k + i * (x1 - x0 - 12 * k) / 16
        d.polygon([(zx, top), (zx + (x1 - x0 - 12 * k) / 32, top - 7 * k), (zx + (x1 - x0 - 12 * k) / 16, top)], fill=mix(body, (0, 0, 0), .22))
    d.rectangle([x0 + 6 * k, top + 40 * k, x1 - 6 * k, top + 46 * k], fill=mix(body, (255, 255, 255), .25))
    d.rectangle([x0, top + 60 * k, x0 + 14 * k, bottom - 14 * k], fill=mix(body, (0, 0, 0), .12))
    d.rectangle([x1 - 14 * k, top + 60 * k, x1, bottom - 14 * k], fill=mix(body, (0, 0, 0), .12))
    # label with a flowing band
    lx0, lx1, ly0, ly1 = x0 + 24 * k, x1 - 24 * k, 150 * k, 384 * k
    d.rounded_rectangle([lx0, ly0, lx1, ly1], radius=14 * k, fill=label)
    wave = [(lx0, ly1 - 52 * k)] + [(lx0 + (lx1 - lx0) * t / 30, ly1 - 52 * k - 14 * k * math.sin(t / 30 * math.pi * 1.6)) for t in range(31)] + [(lx1, ly1), (lx0, ly1)]
    band = Image.new("L", im.size, 0)
    bd = ImageDraw.Draw(band)
    bd.polygon(wave, fill=255)
    clip = Image.new("L", im.size, 0)
    ImageDraw.Draw(clip).rounded_rectangle([lx0, ly0, lx1, ly1], radius=14 * k, fill=255)
    band = Image.composite(band, Image.new("L", im.size, 0), clip)
    im.paste(Image.new("RGB", im.size, accent), (0, 0), band)
    d = ImageDraw.Draw(im)
    # emblem: a bean in a ring
    cx, cy = (lx0 + lx1) / 2, 196 * k
    d.ellipse([cx - 26 * k, cy - 26 * k, cx + 26 * k, cy + 26 * k], outline=ink, width=3 * k)
    bean(d, cx, cy, 15 * k, ink, 25, line=label)
    d.text((cx, 248 * k), title, font=font("arabic", 800, 25), fill=ink, anchor="mm", direction="rtl")
    d.text((cx, 278 * k), subtitle, font=font("arabic", 500, 13), fill=mix(ink, label, .3), anchor="mm", direction="rtl")
    if notes:
        d.text((cx, 300 * k), notes, font=font("arabic", 400, 11), fill=mix(ink, label, .4), anchor="mm", direction="rtl")
    d.text((lx1 - 12 * k, ly1 - 22 * k), weight, font=font("arabic", 700, 12), fill=label, anchor="rm", direction="rtl")
    # valve
    d.ellipse([cx - 9 * k, 112 * k, cx + 9 * k, 130 * k], fill=mix(body, (255, 255, 255), .18), outline=mix(body, (0, 0, 0), .3), width=2 * k)
    finish(im, w, h, name)


def moka(name):
    w = h = 480
    im, d = canvas(w, h)
    k = S
    shadow(im, [140 * k, 405 * k, 340 * k, 440 * k])
    d = ImageDraw.Draw(im)
    steel, dark, light = rgb("#b9b4ae"), rgb("#8d8780"), rgb("#e4e0da")
    cx = 240 * k

    def facets(y0, y1, top_w, bot_w):
        n = 6
        for i in range(n):
            t0, t1 = i / n, (i + 1) / n
            p = [(cx - top_w / 2 + top_w * t0, y0), (cx - top_w / 2 + top_w * t1, y0), (cx - bot_w / 2 + bot_w * t1, y1), (cx - bot_w / 2 + bot_w * t0, y1)]
            shade = [dark, steel, light, light, steel, dark][i]
            d.polygon(p, fill=shade)
    facets(270 * k, 400 * k, 120 * k, 170 * k)  # boiler
    d.rectangle([cx - 66 * k, 256 * k, cx + 66 * k, 272 * k], fill=dark)  # waist
    facets(130 * k, 258 * k, 150 * k, 110 * k)  # collector
    d.polygon([(cx - 75 * k, 132 * k), (cx - 112 * k, 112 * k), (cx - 70 * k, 152 * k)], fill=steel)  # spout
    d.rounded_rectangle([cx - 80 * k, 112 * k, cx + 80 * k, 134 * k], radius=8 * k, fill=steel, outline=dark, width=2 * k)  # lid
    d.ellipse([cx - 14 * k, 94 * k, cx + 14 * k, 116 * k], fill=ESPRESSO)  # knob
    d.rounded_rectangle([cx + 74 * k, 150 * k, cx + 128 * k, 168 * k], radius=8 * k, fill=ESPRESSO)  # handle
    d.rounded_rectangle([cx + 104 * k, 150 * k, cx + 126 * k, 250 * k], radius=10 * k, fill=ESPRESSO)
    d.polygon([(cx - 12 * k, 300 * k), (cx + 12 * k, 300 * k), (cx, 318 * k)], fill=dark)  # valve
    finish(im, w, h, name)


def grinder(name):
    w = h = 480
    im, d = canvas(w, h)
    k = S
    shadow(im, [160 * k, 405 * k, 320 * k, 440 * k])
    d = ImageDraw.Draw(im)
    wood, steel, dark = rgb("#a0673d"), rgb("#c9c4bd"), rgb("#4a2e1f")
    cx = 240 * k
    d.rounded_rectangle([cx - 52 * k, 150 * k, cx + 52 * k, 400 * k], radius=14 * k, fill=steel)
    for i, sh in enumerate([.0, .08, .16, .08, .0]):
        pass
    d.rectangle([cx - 52 * k, 150 * k, cx - 30 * k, 400 * k], fill=mix(steel, (0, 0, 0), .12))
    d.rectangle([cx + 26 * k, 150 * k, cx + 40 * k, 400 * k], fill=mix(steel, (255, 255, 255), .35))
    d.rounded_rectangle([cx - 56 * k, 300 * k, cx + 56 * k, 404 * k], radius=14 * k, fill=wood)
    d.rectangle([cx - 56 * k, 300 * k, cx + 56 * k, 312 * k], fill=mix(wood, (0, 0, 0), .2))
    d.ellipse([cx - 54 * k, 136 * k, cx + 54 * k, 164 * k], fill=mix(steel, (0, 0, 0), .2))
    d.rounded_rectangle([cx - 8 * k, 104 * k, cx + 8 * k, 146 * k], radius=4 * k, fill=dark)  # shaft
    d.rounded_rectangle([cx - 6 * k, 96 * k, cx + 120 * k, 112 * k], radius=8 * k, fill=dark)  # crank arm
    d.ellipse([cx + 104 * k, 62 * k, cx + 140 * k, 112 * k], fill=wood)  # knob
    finish(im, w, h, name)


def dripper(name):
    w = h = 480
    im, d = canvas(w, h)
    k = S
    shadow(im, [130 * k, 395 * k, 350 * k, 435 * k])
    d = ImageDraw.Draw(im)
    ceramic, shade = rgb("#fdfbf7"), rgb("#e6ddd2")
    cx = 240 * k
    d.rounded_rectangle([cx - 100 * k, 340 * k, cx + 100 * k, 362 * k], radius=10 * k, fill=shade)  # base plate
    d.polygon([(cx - 120 * k, 130 * k), (cx + 120 * k, 130 * k), (cx + 34 * k, 342 * k), (cx - 34 * k, 342 * k)], fill=ceramic)
    d.polygon([(cx + 60 * k, 130 * k), (cx + 120 * k, 130 * k), (cx + 34 * k, 342 * k), (cx + 12 * k, 342 * k)], fill=shade)
    for i in range(-3, 4):
        d.line([(cx + i * 26 * k, 150 * k), (cx + i * 7 * k, 330 * k)], fill=mix(shade, (0, 0, 0), .06), width=3 * k)
    d.ellipse([cx - 122 * k, 118 * k, cx + 122 * k, 144 * k], fill=shade)
    d.ellipse([cx - 108 * k, 122 * k, cx + 108 * k, 140 * k], fill=mix(ESPRESSO, MOCHA, .4))  # coffee bed
    d.arc([cx + 82 * k, 170 * k, cx + 156 * k, 260 * k], -80, 80, fill=ceramic, width=16 * k)  # handle
    finish(im, w, h, name)


def cup(name):
    w = h = 480
    im, d = canvas(w, h)
    k = S
    shadow(im, [110 * k, 380 * k, 370 * k, 425 * k])
    d = ImageDraw.Draw(im)
    glaze, edge = rgb("#efe6da"), rgb("#d7c8b6")
    cx = 240 * k
    d.ellipse([cx - 150 * k, 340 * k, cx + 150 * k, 392 * k], fill=edge)  # saucer
    d.ellipse([cx - 138 * k, 336 * k, cx + 138 * k, 380 * k], fill=glaze)
    d.arc([cx + 72 * k, 200 * k, cx + 150 * k, 300 * k], -90, 90, fill=glaze, width=18 * k)  # handle
    d.chord([cx - 104 * k, 120 * k, cx + 104 * k, 370 * k], 0, 180, fill=glaze)  # bowl
    d.rectangle([cx - 104 * k, 196 * k, cx + 104 * k, 246 * k], fill=glaze)
    d.ellipse([cx - 104 * k, 176 * k, cx + 104 * k, 216 * k], fill=edge)
    d.ellipse([cx - 94 * k, 182 * k, cx + 94 * k, 212 * k], fill=MOCHA)  # coffee
    d.ellipse([cx - 40 * k, 188 * k, cx + 40 * k, 206 * k], fill=CARAMEL)  # crema
    d.polygon([(cx, 189 * k), (cx + 14 * k, 197 * k), (cx, 205 * k), (cx - 14 * k, 197 * k)], fill=mix(CARAMEL, PAPER, .5))
    finish(im, w, h, name)


def hero(name):
    w = h = 960
    im = Image.new("RGB", (w * S, h * S), ESPRESSO)
    d = ImageDraw.Draw(im)
    k = S * 2
    for i in range(14):  # warm rings
        r = (470 - i * 22) * S
        d.ellipse([w * S / 2 - r, h * S / 2 - r, w * S / 2 + r, h * S / 2 + r], outline=mix(ESPRESSO, MOCHA, .25 + i * .02), width=2 * S)
    d.ellipse([w * S / 2 - 300 * S, h * S / 2 - 300 * S, w * S / 2 + 300 * S, h * S / 2 + 300 * S], fill=mix(MOCHA, ESPRESSO, .35))
    rnd = random.Random(3)
    for _ in range(26):
        a, r = rnd.uniform(0, 2 * math.pi), rnd.uniform(330, 450) * S
        bean(d, w * S / 2 + r * math.cos(a), h * S / 2 + r * math.sin(a), rnd.uniform(10, 18) * S, mix(MOCHA, CARAMEL, rnd.uniform(0, .5)), rnd.uniform(0, 180), line=ESPRESSO)
    # a cup in the middle, with steam
    sub, sd = Image.new("RGBA", (480 * S, 480 * S), (0, 0, 0, 0)), None
    glaze, edge = rgb("#f3eadf"), rgb("#d9c9b6")
    c = Image.new("RGB", (480 * S, 480 * S), mix(MOCHA, ESPRESSO, .35))
    cd = ImageDraw.Draw(c)
    kk = S
    cx = 240 * kk
    cd.ellipse([cx - 150 * kk, 340 * kk, cx + 150 * kk, 392 * kk], fill=edge)
    cd.ellipse([cx - 138 * kk, 336 * kk, cx + 138 * kk, 380 * kk], fill=glaze)
    cd.arc([cx + 72 * kk, 200 * kk, cx + 150 * kk, 300 * kk], -90, 90, fill=glaze, width=18 * kk)
    cd.chord([cx - 104 * kk, 120 * kk, cx + 104 * kk, 370 * kk], 0, 180, fill=glaze)
    cd.rectangle([cx - 104 * kk, 196 * kk, cx + 104 * kk, 246 * kk], fill=glaze)
    cd.ellipse([cx - 104 * kk, 176 * kk, cx + 104 * kk, 216 * kk], fill=edge)
    cd.ellipse([cx - 94 * kk, 182 * kk, cx + 94 * kk, 212 * kk], fill=MOCHA)
    cd.ellipse([cx - 40 * kk, 188 * kk, cx + 40 * kk, 206 * kk], fill=CARAMEL)
    for j, off in enumerate([-40, 0, 40]):
        pts = [(cx + off * kk + 12 * kk * math.sin(t / 10 * math.pi * 2 + j), (160 - t * 9) * kk) for t in range(11)]
        cd.line(pts, fill=mix(glaze, MOCHA, .25), width=7 * kk, joint="curve")
    m = Image.new("L", c.size, 0)
    ImageDraw.Draw(m).ellipse([0, 0, 480 * S, 480 * S], fill=255)
    im.paste(c.resize((560 * S, 560 * S), Image.LANCZOS), (int(w * S / 2 - 280 * S), int(h * S / 2 - 290 * S)), m.resize((560 * S, 560 * S)))
    finish(im, w, h, name)


if __name__ == "__main__":
    print("starter assets (append to STARTER_ASSETS):")
    hero("sofreh-shop.webp")
    bag("sofreh-shop-product-1.webp", "اسپرسو بلند", "۷۰٪ عربیکا، ۳۰٪ روبوستا", rgb("#7a4a2c"), PAPER, CARAMEL, ESPRESSO, notes="شکلات تلخ، کارامل")
    bag("sofreh-shop-product-2.webp", "عربیکا اتیوپی", "تک‌خاستگاه، رست روشن", rgb("#c99a6b"), PAPER, rgb("#e2b77f"), ESPRESSO, notes="گل یاس، لیمو")
    bag("sofreh-shop-product-3.webp", "عربیکا برزیل", "تک‌خاستگاه، رست متوسط", rgb("#4f6b4a"), PAPER, rgb("#9fb58e"), ESPRESSO, notes="فندق، کاکائو")
    bag("sofreh-shop-product-4.webp", "قهوهٔ ترک", "آسیاب پودری، رست تیره", rgb("#7d2e2a"), PAPER, rgb("#d08a63"), ESPRESSO, notes="ادویه، شکلات")
    moka("sofreh-shop-product-5.webp")
    grinder("sofreh-shop-product-6.webp")
    dripper("sofreh-shop-product-7.webp")
    cup("sofreh-shop-product-8.webp")
