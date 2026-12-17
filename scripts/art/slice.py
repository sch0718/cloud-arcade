"""그림 시트를 칸별로 잘라 투명 여백을 걷고 public/art/에 넣는다.
사용: python3 scripts/art/slice.py  (원본은 ~/01.workspace/media/game-assets/cloud-arcade)"""
from pathlib import Path
from PIL import Image

SRC = Path.home() / '01.workspace/media/game-assets/cloud-arcade'
OUT = Path(__file__).resolve().parents[2] / 'public/art'

def cells(img, cols, rows):
    w, h = img.width // cols, img.height // rows
    for r in range(rows):
        for c in range(cols):
            yield img.crop((c * w, r * h, (c + 1) * w, (r + 1) * h))

def trim_save(im, path, size):
    a = im.getchannel('A').point(lambda v: 255 if v > 24 else 0)
    box = a.getbbox()
    if box:
        im = im.crop(box)
    im.thumbnail((size, size), Image.LANCZOS)
    # 정사각 캔버스 가운데(아래 맞춤)에 놓는다
    can = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    can.paste(im, ((size - im.width) // 2, size - im.height), im)
    path.parent.mkdir(parents=True, exist_ok=True)
    can.save(path, optimize=True)

MOODS = ['idle', 'happy', 'sad', 'think']
for ch in ['cat', 'bunny', 'hamster', 'penguin', 'fox', 'bear']:
    img = Image.open(SRC / f'02-moods/{ch}/out.png').convert('RGBA')
    for mood, im in zip(MOODS, cells(img, 2, 2)):
        trim_save(im, OUT / f'chars/{ch}-{mood}.png', 320)

ICONS = {
    'paris': ['cite', 'louvre', 'montmartre', 'opera', 'lafayette', 'eiffel', 'versailles', 'orsay', 'champs'],
    'sevilla': ['alcazar', 'cathedral', 'plaza-espana', 'torre-oro', 'santa-cruz', 'triana', 'setas', 'flamenco', 'orange-tree'],
    'barcelona': ['sagrada', 'batllo', 'guell', 'bunkers', 'boqueria', 'montjuic', 'gothic', 'mila', 'beach'],
    'food1': ['croissant', 'macaron', 'baguette', 'chocolat', 'crepe', 'montblanc', 'churros', 'jamon', 'tapas'],
    'food2': ['salmorejo', 'orange', 'gazpacho', 'paella', 'pan-tomate', 'crema-catalana', 'croquetas', 'turron', 'milktea'],
}
for sheet, names in ICONS.items():
    img = Image.open(SRC / f'03-icons/{sheet}/out.png').convert('RGBA')
    sub = 'food' if sheet.startswith('food') else 'places'
    for name, im in zip(names, cells(img, 3, 3)):
        trim_save(im, OUT / f'{sub}/{name}.png', 256)

img = Image.open(SRC / '04-pieces/out.png').convert('RGBA')
for name, im in zip(['croissant', 'churro', 'candy', 'pink', 'mint', 'star'], cells(img, 3, 2)):
    trim_save(im, OUT / f'pieces/{name}.png', 160)
print('ok')
