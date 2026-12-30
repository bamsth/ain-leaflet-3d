"""인쇄용 PDF → 3D에 입힐 그림(webp). 문구를 고친 뒤 다시 실행한다.
uv run --no-project --with pymupdf --with pillow python blender/textures.py <'1-입원퇴원 접지리플렛' 결과물 폴더>"""
import sys
from pathlib import Path
import pymupdf
from PIL import Image

MM = 72 / 25.4
out = Path(__file__).resolve().parent.parent / "assets"
for n in (3, 4):
    doc = pymupdf.open(Path(sys.argv[1]) / f"아인-입원-안내-{n}단접지-인쇄용-CMYK.pdf")
    for page, side in zip(doc, ("out", "in")):
        r = page.rect
        px = page.get_pixmap(dpi=250, clip=pymupdf.Rect(3 * MM, 3 * MM, r.width - 3 * MM, r.height - 3 * MM), colorspace=pymupdf.csRGB)
        img = Image.frombytes("RGB", (px.width, px.height), px.samples)
        img.save(out / f"fold{n}-{side}.webp", quality=86, method=6)
        img.resize((2048, round(2048 * img.height / img.width)), Image.LANCZOS).save(out / f"fold{n}-{side}-m.webp", quality=86, method=6)  # 휴대폰용
        print(n, side, img.size)
