# Builds the onyshop logo SVGs (text outlined with Vazirmatn). Needs: pip install uharfbuzz fonttools brotli; run: python3 docs/brand/generate.py
import io, uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
import os
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),"..",".."))
F=ROOT+"/node_modules/.pnpm/@fontsource-variable+vazirmatn@5.3.0/node_modules/@fontsource-variable/vazirmatn/files/vazirmatn-%s-wght-normal.woff2"
OUT=ROOT+"/docs/brand/"
_c={}
def font(sub,w):
    k=(sub,w)
    if k not in _c:
        f=TTFont(F%sub); f.flavor=None
        f=instancer.instantiateVariableFont(f,{"wght":w})
        b=io.BytesIO(); f.save(b); data=b.getvalue()
        _c[k]=(TTFont(io.BytesIO(data)), hb.Font(hb.Face(data)))
    return _c[k]
def text(s,sub,w,size,x,y,fill,anchor="start",spacing=0):
    """Outlined text; x is the left edge (start) or right edge (end). Returns (svg, width)."""
    tt,hf=font(sub,w); upem=tt["head"].unitsPerEm; sc=size/upem
    buf=hb.Buffer(); buf.add_str(s); buf.guess_segment_properties(); hb.shape(hf,buf)
    gs=tt.getGlyphSet(); order=tt.getGlyphOrder()
    pen=SVGPathPen(gs); cx=0; items=[]
    for info,pos in zip(buf.glyph_infos,buf.glyph_positions):
        items.append((order[info.codepoint],cx+pos.x_offset,pos.y_offset)); cx+=pos.x_advance+spacing/sc
    width=(cx-spacing/sc)*sc
    x0=x if anchor=="start" else x-width
    for name,gx,gy in items:
        gs[name].draw(TransformPen(pen,(sc,0,0,-sc,x0+gx*sc,y-gy*sc)))
    return f'<path fill="{fill}" d="{pen.getCommands()}"/>', width

P,A,D,BG,S,BR="#4F35E8","#C6FF4D","#151526","#F6F5FA","#FFFFFF","#E7E5EF"
def mark(x,y,s,bg=P,bag=S,spark=A):
    k=s/120
    return f'''<g transform="translate({x} {y}) scale({k})">
  <rect width="120" height="120" rx="30" fill="{bg}"/>
  <path d="M30 52a6 6 0 0 1 6-6h48a6 6 0 0 1 6 6l-2.6 36a10 10 0 0 1-10 9.3H42.6a10 10 0 0 1-10-9.3z" fill="{bag}"/>
  <path d="M47 58V42a13 13 0 0 1 26 0v16" fill="none" stroke="{bag}" stroke-width="6.5" stroke-linecap="round"/>
  <path d="M47 46.5V58M73 46.5V58" fill="none" stroke="{bg}" stroke-width="6.5" stroke-linecap="round"/>
  <path d="M54.5 66.5v16a2.4 2.4 0 0 0 3.7 2l12.6-8a2.4 2.4 0 0 0 0-4l-12.6-8a2.4 2.4 0 0 0-3.7 2z" fill="{bg}"/>
  <path d="M95 14c1.4 7.6 3.4 9.6 11 11-7.6 1.4-9.6 3.4-11 11-1.4-7.6-3.4-9.6-11-11 7.6-1.4 9.6-3.4 11-11z" fill="{spark}"/>
</g>'''
def svg(w,h,body,bg=None,x0=0):
    x0=round(x0); vw=w-x0
    r=f'<rect x="{x0}" width="{vw}" height="{h}" fill="{bg}"/>' if bg else ""
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0} 0 {vw} {h}" width="{vw}" height="{h}">{r}{body}</svg>\n'
def save(n,s): open(OUT+n,"w").write(s)

# icon
save("onyshop-mark.svg", svg(120,120,mark(0,0,120)))
# horizontal lockup (RTL: mark on the right)
def lockup(dark=False, slogan=True):
    W,H=(760,230) if slogan else (620,160)
    fg= S if dark else D; sub="#A9A7C2" if dark else "#6B6984"; shop= "#8C7BFF" if dark else P
    m=mark(W-150,(H-130)/2 if not slogan else 30,130, bg=P)
    R=W-180
    b,wb=text("آنی","arabic",900,72,R,108 if slogan else 100,fg,"end")
    a,wa=text("شاپ","arabic",900,72,R-wb-8,108 if slogan else 100,shop,"end")
    c,wc=text("ONY SHOP","latin",700,20,R,146 if slogan else 136,sub,"end",spacing=5)
    body=m+a+b+c
    left=min(R-wb-8-wa, R-wc)
    if slogan:
        t,wt=text("کسب و کارت از اینجا شروع میشه","arabic",600,23,R-18,199,D,"end")
        left=min(left,R-wt-36)
        body+=f'<rect x="{R-wt-36}" y="166" width="{wt+36}" height="46" rx="23" fill="{A}"/>'+t
    return svg(W,H,body,D if dark else None,x0=left-30)
save("onyshop-logo.svg",lockup())
save("onyshop-logo-dark.svg",lockup(dark=True))
save("onyshop-logo-compact.svg",lockup(slogan=False))
# app icon on dark (favicon style)
save("onyshop-mark-dark.svg", svg(120,120,mark(0,0,120,bg=D,bag=S,spark=A)))
print("ok")
