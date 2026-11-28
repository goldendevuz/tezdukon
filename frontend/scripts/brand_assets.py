"""
public/logo.svg'dan favicon/PWA ikonkalari, OG rasmi (1200x630), bot avatari va 1024 px logoni yaratadi.

    uv run --no-project --with resvg-py --with pillow --with fonttools --with brotli python scripts/brand_assets.py

Manrope shrifti `npm ci` dan keyin node_modules/@fontsource-variable/manrope'dan olinadi.
"""

import io
import re
import tempfile
from pathlib import Path

import resvg_py
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from PIL import Image

FRONTEND = Path(__file__).resolve().parent.parent
PUBLIC = FRONTEND / "public"
BRAND = FRONTEND.parent / "docs" / "brand"
INK = "#15112E"

logo = (PUBLIC / "logo.svg").read_text()
inner = re.search(r"<svg[^>]*>(.*)</svg>", logo, re.S).group(1)
gradient = re.search(r"<defs>(.*)</defs>", logo, re.S).group(1)
# Sumka va chaqmoq (fon plitkasisiz) — avatar uchun
bag = re.search(r"<g transform[^>]*>(.*)</g>", logo, re.S).group(1)
# Qattiq soya faqat sumka tanasiga: tutqich soyasi kichik o'lchamda ikkilanib ko'rinadi
body = re.findall(r"<path[^>]*/>", bag)[1]
shadow = re.sub(r'(fill|stroke)="#[0-9A-Fa-f]{3,6}"', rf'\1="{INK}"', body)

fonts = []
tmp = Path(tempfile.mkdtemp())
for weight in (700, 800):
    source = FRONTEND / "node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2"
    font = instantiateVariableFont(TTFont(source), {"wght": weight})
    font.flavor = None
    font["name"].setName("Manrope", 1, 3, 1, 0x409)
    font["name"].setName("Manrope", 16, 3, 1, 0x409)
    font["OS/2"].usWeightClass = weight
    path = tmp / f"manrope-{weight}.ttf"
    font.save(path)
    fonts.append(str(path))


def render(svg: str, w: int, h: int | None = None) -> Image.Image:
    data = resvg_py.svg_to_bytes(svg_string=svg, width=w, height=h or w, font_files=fonts)
    return Image.open(io.BytesIO(bytes(data))).convert("RGBA")


def save(im: Image.Image, path: Path) -> None:
    im.save(path, optimize=True)


for size, name in ((32, "favicon-32.png"), (48, "favicon-48.png"), (192, "icon-192.png"), (512, "icon-512.png")):
    save(render(logo, size), PUBLIC / name)
# iOS shaffof joyni qora qiladi — och fon qo'yamiz
apple = Image.new("RGBA", (180, 180), "#F6F4FF")
apple.alpha_composite(render(logo, 156), (12, 12))
save(apple, PUBLIC / "apple-touch-icon.png")
icons = [render(logo, n) for n in (48, 32, 16)]
icons[0].save(PUBLIC / "favicon.ico", sizes=[(48, 48), (32, 32), (16, 16)], append_images=icons[1:])
save(render(logo, 1024), BRAND / "logo-1024.png")

# Telegram avatari doira shaklida kesiladi: fon to'liq, belgi xavfsiz zonada
avatar = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <defs>{gradient}</defs>
  <rect width="100" height="100" fill="url(#tz-g)"/>
  <g transform="translate(50 50) scale(0.8) translate(-50 -50)">
    <g transform="translate(5 5)">{shadow}</g>
    {bag}
  </g>
</svg>
"""
(BRAND / "bot-avatar.svg").write_text(avatar)
save(render(avatar, 640), BRAND / "bot-avatar-640.png")

og = f"""<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>{gradient}</defs>
  <rect width="1200" height="630" fill="#F6F4FF"/>
  <circle cx="60" cy="-20" r="330" fill="#D8CFFA"/>
  <circle cx="1180" cy="340" r="290" fill="#C3DCF0"/>
  <circle cx="500" cy="720" r="260" fill="#F8E5BA"/>
  <g transform="translate(80 66) scale(1.16)">{inner}</g>
  <text x="222" y="148" font-family="Manrope" font-weight="800" font-size="62" fill="{INK}" letter-spacing="-1">Tezdukon</text>
  <rect x="76" y="360" width="470" height="30" fill="#FFC93C"/>
  <text x="80" y="288" font-family="Manrope" font-weight="800" font-size="86" fill="{INK}" letter-spacing="-2">Do‘koningiz</text>
  <text x="80" y="378" font-family="Manrope" font-weight="800" font-size="86" fill="{INK}" letter-spacing="-2">Telegramda</text>
  <text x="80" y="466" font-family="Manrope" font-weight="700" font-size="34" fill="#55526E">Katalog, buyurtma, ombor va yetkazib berish</text>
  <rect x="86" y="528" width="260" height="62" rx="31" fill="#6849E4"/>
  <rect x="80" y="520" width="260" height="62" rx="31" fill="{INK}"/>
  <text x="210" y="562" text-anchor="middle" font-family="Manrope" font-weight="800" font-size="30" fill="#FFFFFF">tezdukon.uz</text>
  <g transform="translate(790 125) rotate(7 190 190) scale(3.8)">{inner}</g>
</svg>"""
save(render(og, 1200, 630), PUBLIC / "og.png")
print("ok")
