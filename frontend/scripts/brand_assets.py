"""
public/logo.svg'dan favicon/PWA PNG'lari va OG rasmini (1200x630) yaratadi.

    uv run --no-project --with resvg-py python scripts/brand_assets.py path/to/Manrope.ttf

Manrope: https://github.com/google/fonts/tree/main/ofl/manrope (OFL).
"""

import re
import sys
from pathlib import Path

import resvg_py

PUBLIC = Path(__file__).resolve().parent.parent / "public"
font = sys.argv[1]
logo = (PUBLIC / "logo.svg").read_text()
inner = re.search(r"<svg[^>]*>(.*)</svg>", logo, re.S).group(1)


def png(svg: str, out: str, w: int, h: int) -> None:
    data = resvg_py.svg_to_bytes(svg_string=svg, width=w, height=h, font_files=[font])
    (PUBLIC / out).write_bytes(bytes(data))


for size, name in ((32, "favicon-32.png"), (180, "apple-touch-icon.png"), (192, "icon-192.png"), (512, "icon-512.png")):
    png(logo, name, size, size)

og = f"""<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <radialGradient id="glow" cx="0.85" cy="0.1" r="0.8">
      <stop offset="0" stop-color="#6849E4" stop-opacity="0.45"/>
      <stop offset="1" stop-color="#0B0914" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="630" fill="#0B0914"/>
  <rect width="1200" height="630" fill="url(#glow)"/>
  <g transform="translate(88 96) scale(1.36)">{inner}</g>
  <text x="250" y="190" font-family="Manrope" font-weight="800" font-size="104" fill="#FFFFFF" letter-spacing="-3">Tezdukon</text>
  <text x="88" y="420" font-family="Manrope" font-weight="700" font-size="60" fill="#FFFFFF">Telegramda do‘kon, menyu va bron.</text>
  <text x="88" y="500" font-family="Manrope" font-weight="700" font-size="60" fill="#A99CF5">5 daqiqada.</text>
  <text x="88" y="575" font-family="Manrope" font-weight="500" font-size="30" fill="#8E8AA3">tezdukon.uz</text>
</svg>"""
png(og, "og.png", 1200, 630)
print("ok")
