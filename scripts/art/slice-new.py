"""간식 팡팡·골목 막기 그림 시트(3×2)를 잘라 임시 SVG를 PNG로 바꾼다.
사용: python3 scripts/art/slice-new.py [시트.png]
기본 시트는 ~/01.workspace/media/game-assets/cloud-arcade/05-snacks/out.png.
배경은 투명이거나 자홍(#FF00FF) 단색이어야 한다. 여러 번 돌려도 된다."""
import sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/art/pieces'
SHEET = Path(sys.argv[1]) if len(sys.argv) > 1 else Path.home() / '01.workspace/media/game-assets/cloud-arcade/05-snacks/out.png'
NAMES = ['blueberry', 'line', 'bomb', 'rainbow', 'caramel', 'flowerpot']
SIZE = 192


def key_out(im):
    """자홍 배경을 지운다. 외곽선에 섞인 자홍은 반투명으로 풀고 색에서 뺀다."""
    if im.getchannel('A').getextrema()[0] < 16:
        return im
    corner = im.getpixel((2, 2))
    if not (corner[0] > 200 and corner[1] < 80 and corner[2] > 200):
        sys.exit(f'배경이 투명도 자홍도 아닙니다(모서리 색 {corner[:3]}). 배경을 #FF00FF로 다시 그려 주세요.')
    data = im.tobytes()
    out = bytearray(data)
    for i in range(0, len(data), 4):
        r, g, b = data[i : i + 3]
        m = min(r, b) - g  # 자홍에 가까울수록 큼
        if m > 90:
            a = max(0, 255 - (m - 90) * 2)
            out[i : i + 4] = bytes((min(r, g + 60), g, min(b, g + 60), a if a > 24 else 0))
    return Image.frombytes('RGBA', im.size, bytes(out))


sheet = key_out(Image.open(SHEET).convert('RGBA'))
w, h = sheet.width // 3, sheet.height // 2
cut = {}
for k, name in enumerate(NAMES):
    cell = sheet.crop((k % 3 * w, k // 3 * h, (k % 3 + 1) * w, (k // 3 + 1) * h))
    box = cell.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()
    if not box:
        sys.exit(f'{name} 칸이 비었습니다. 3×2 배치를 확인하세요.')
    cut[name] = cell.crop(box)

# 줄·폭탄 표시는 간식 위에 겹치므로 가운데가 비어 있어야 한다
for name in ('line', 'bomb'):
    im = cut[name]
    if im.getpixel((im.width // 2, im.height // 2))[3] > 40:
        sys.exit(f'{name} 가운데가 비어 있지 않습니다. 가운데를 비워 다시 그려 주세요.')

for name, im in cut.items():
    # 작은 그림도 칸을 채우게 키우고 정사각형 가운데에 놓는다
    f = SIZE / max(im.size)
    im = im.resize((max(1, round(im.width * f)), max(1, round(im.height * f))), Image.LANCZOS)
    can = Image.new('RGBA', (SIZE, SIZE))
    can.paste(im, ((SIZE - im.width) // 2, (SIZE - im.height) // 2))
    can.save(OUT / f'{name}.png', optimize=True)

for f in ('src/data/gameArt.ts', 'src/games/index.ts'):
    p = ROOT / f
    t = p.read_text(encoding='utf-8')
    for name in NAMES:
        t = t.replace(f'art/pieces/{name}.svg', f'art/pieces/{name}.png')
    p.write_text(t, encoding='utf-8')
for name in NAMES:
    (OUT / f'{name}.svg').unlink(missing_ok=True)
print('그림 6장을 바꿨습니다:', ', '.join(NAMES))
