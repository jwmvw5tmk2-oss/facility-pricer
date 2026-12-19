"""Build the branded NSIS installer assets for the HFCE desktop app.

Inputs (all already in the repo):
  desktop/build/icon.png  the app logo (512x512)
Font: IBM Plex Sans Arabic (the web app's font, SIL OFL). Pass the folder that
holds the woff2 files, e.g. from `npm pack @fontsource/ibm-plex-sans-arabic`:
  python3 desktop/scripts/make-installer-assets.py <fontsource>/package/files

Outputs in desktop/build/:
  installerSidebar.bmp, uninstallerSidebar.bmp  164x314, welcome and finish pages
  installerHeader.bmp                            150x57, top banner of inner pages
  installerIcon.ico, uninstallerIcon.ico, installerHeaderIcon.ico
Requires Pillow and Playwright (Chromium) for crisp Arabic shaping.
"""
import base64, io, sys, pathlib
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
BUILD = ROOT / "build"
FONTS = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None

# programme identity (index.html theme tokens)
DEEP, TEAL, PINE, GOLD, GOLD2, PAPER = "#1B4644", "#2E6B68", "#0B4D38", "#C79B57", "#D9B26F", "#F1F4F1"


def glyph_png():
    """Logo glyph (bed and gold cross) on a transparent background, keyed out of the icon tile."""
    im = Image.open(BUILD / "icon.png").convert("RGB")
    w, h = im.size
    bg = im.getpixel((w // 2, int(h * 0.82)))
    out = Image.new("RGBA", im.size)
    src, dst = im.load(), out.load()
    for y in range(h):
        for x in range(w):
            r, g, b = src[x, y]
            d = ((r - bg[0]) ** 2 + (g - bg[1]) ** 2 + (b - bg[2]) ** 2) ** 0.5
            gold = r > g + 25 and r > b + 60
            full = 150.0 if gold else 300.0
            a = max(0.0, min(1.0, (d - 18) / full))
            if gold:
                dst[x, y] = (0xC7, 0x9B, 0x57, int(255 * a))
            else:
                dst[x, y] = (255, 255, 255, int(255 * a))
    out = out.crop(out.getbbox())
    buf = io.BytesIO(); out.save(buf, "PNG")
    return base64.b64encode(buf.getvalue()).decode()


def font_css():
    if not FONTS:
        return ""
    css = ""
    for wt in (400, 600, 700):
        f = FONTS / f"ibm-plex-sans-arabic-arabic-{wt}-normal.woff2"
        lat = FONTS / f"ibm-plex-sans-arabic-latin-{wt}-normal.woff2"
        for p in (f, lat):
            if p.exists():
                b = base64.b64encode(p.read_bytes()).decode()
                css += f"@font-face{{font-family:Plex;font-weight:{wt};src:url(data:font/woff2;base64,{b}) format('woff2')}}"
    return css


GRID = ("background-image:linear-gradient(rgba(255,255,255,.035) 1px,transparent 1px),"
        "linear-gradient(90deg,rgba(255,255,255,.035) 1px,transparent 1px),"
        "linear-gradient(rgba(255,255,255,.055) 1px,transparent 1px),"
        "linear-gradient(90deg,rgba(255,255,255,.055) 1px,transparent 1px);"
        "background-size:10px 10px,10px 10px,50px 50px,50px 50px;background-position:-1px -1px")


def sidebar_html(g, fcss):
    ticks = "".join(
        f'<i style="left:{x}px;height:{9 if x % 30 == 0 else 5}px"></i>' for x in range(0, 121, 10))
    return f"""<html><head><style>{fcss}
*{{margin:0;box-sizing:border-box}}
body{{width:164px;height:314px;overflow:hidden;font-family:Plex,sans-serif;
 background:radial-gradient(120px 110px at 82% 4%,rgba(199,155,87,.22),transparent 70%),
 radial-gradient(160px 160px at 0% 100%,rgba(46,107,104,.55),transparent 70%),
 linear-gradient(170deg,{TEAL} 0%,{DEEP} 46%,#122E2D 100%)}}
.grid{{position:absolute;inset:0;{GRID}}}
.card{{position:absolute;left:30px;top:34px;width:104px;height:104px;border-radius:24px;
 background:linear-gradient(160deg,rgba(255,255,255,.16),rgba(255,255,255,.04));
 border:1px solid rgba(255,255,255,.26);box-shadow:0 14px 26px -12px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.25);
 display:flex;align-items:center;justify-content:center}}
.card img{{width:68px}}
.t{{position:absolute;right:0;left:0;top:158px;text-align:center;color:#fff;font-weight:700;font-size:15.5px;line-height:1.35;direction:rtl}}
.rule{{position:absolute;left:62px;width:40px;top:192px;height:2px;border-radius:2px;background:{GOLD}}}
.l{{position:absolute;left:0;right:0;top:202px;text-align:center;color:{GOLD2};font-weight:600;font-size:12px;letter-spacing:3px;font-family:Plex,'DejaVu Sans',sans-serif}}
.s{{position:absolute;left:0;right:0;top:220px;text-align:center;color:rgba(255,255,255,.62);font-size:8.5px;letter-spacing:.2px;font-family:Plex,'DejaVu Sans',sans-serif}}
.ruler{{position:absolute;left:22px;top:272px;width:120px;height:12px}}
.ruler b{{position:absolute;left:0;right:0;top:0;height:1px;background:rgba(255,255,255,.45)}}
.ruler i{{position:absolute;top:0;width:1px;background:rgba(255,255,255,.45)}}
.band{{position:absolute;left:30px;width:58px;top:-3px;height:5px;border-radius:3px;background:linear-gradient(90deg,rgba(199,155,87,.35),{GOLD},rgba(199,155,87,.35))}}
.dot{{position:absolute;left:56px;top:-5px;width:9px;height:9px;border-radius:50%;background:#fff;box-shadow:0 0 0 2px {GOLD}}}
</style></head><body><div class="grid"></div>
<div class="card"><img src="data:image/png;base64,{g}"></div>
<div class="t">مسعر المنشآت الصحية</div><div class="rule"></div>
<div class="l">HFCE</div><div class="s">Healthcare Facility Cost Estimator</div>
<div class="ruler"><b></b>{ticks}<div class="band"></div><div class="dot"></div></div>
</body></html>"""


def header_html(g, fcss):
    return f"""<html><head><style>{fcss}
*{{margin:0;box-sizing:border-box}}
body{{width:150px;height:57px;overflow:hidden;background:#fff;font-family:Plex,'DejaVu Sans',sans-serif}}
.wash{{position:absolute;inset:0;background:linear-gradient(90deg,#fff 0%,{PAPER} 100%)}}
.tile{{position:absolute;right:10px;top:8px;width:41px;height:41px;border-radius:11px;
 background:linear-gradient(160deg,{TEAL},{DEEP});box-shadow:0 6px 12px -7px rgba(11,77,56,.7),inset 0 1px 0 rgba(255,255,255,.25);
 display:flex;align-items:center;justify-content:center}}
.tile img{{width:27px}}
.l{{position:absolute;right:60px;top:13px;color:{DEEP};font-weight:700;font-size:15px;letter-spacing:2.5px}}
.rule{{position:absolute;right:61px;top:34px;width:26px;height:2px;border-radius:2px;background:{GOLD}}}
.s{{position:absolute;right:60px;top:38px;color:{TEAL};font-size:8px;font-weight:600}}
</style></head><body><div class="wash"></div><div class="tile"><img src="data:image/png;base64,{g}"></div>
<div class="l">HFCE</div><div class="rule"></div><div class="s">Cost Estimator</div></body></html>"""


def shoot(page, html, w, h, path):
    page.set_viewport_size({"width": w, "height": h})
    page.set_content(html)
    page.evaluate("document.fonts.ready")
    png = page.screenshot(clip={"x": 0, "y": 0, "width": w, "height": h})
    Image.open(io.BytesIO(png)).convert("RGB").save(path, "BMP")


def main():
    g, fcss = glyph_png(), font_css()
    with sync_playwright() as p:
        b = p.chromium.launch()
        page = b.new_page(device_scale_factor=1)
        shoot(page, sidebar_html(g, fcss), 164, 314, BUILD / "installerSidebar.bmp")
        shoot(page, header_html(g, fcss), 150, 57, BUILD / "installerHeader.bmp")
        b.close()
    (BUILD / "uninstallerSidebar.bmp").write_bytes((BUILD / "installerSidebar.bmp").read_bytes())
    ico = Image.open(BUILD / "icon.png").convert("RGBA")
    sizes = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
    for n in ("installerIcon.ico", "uninstallerIcon.ico", "installerHeaderIcon.ico"):
        ico.save(BUILD / n, sizes=sizes)
    print("ok")


if __name__ == "__main__":
    main()
