#!/usr/bin/env python3
"""
Pictures for the stamp rally (data/rally.json): one round ink stamp per place and the map of Japan they sit on.

  python3 tools/gen_rally.py             # every stamp without a picture, and the map if missing
  python3 tools/gen_rally.py --only kyoto,map

Stamps are 384 px JPEGs in images/rally/<id>.jpg; the map is images/rally/map.jpg. No text in any picture: the app
prints the names. Never print or commit the OpenAI key.
"""
import argparse, base64, io, json, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gen_images as G  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'images' / 'rally'
INK = {'city': 'deep vermilion red', 'skill': 'indigo blue', 'legend': 'gold and black'}
MAP = ('A top-down retro 16-bit pixel-art map of the whole of Japan for an adventure game: all four main islands '
       '(Hokkaido top right, Honshu, Shikoku, Kyushu bottom left) and the Okinawa islands in the lower left corner, in their real '
       'shapes and positions, green land with small pixel mountains and forests, deep blue sea with tiny wave tiles. '
       'Portrait orientation, the country filling the frame. No text, no labels, no letters, no icons, no cities, no people.')


def stamp_prompt(s):
    return (f'A round Japanese souvenir rubber stamp (eki stamp) printed in {INK[s["tier"]]} ink on cream paper, seen straight on, '
            f'filling the square frame: a bold circular border with a simple decorative ring, and inside it {s["art"]}. '
            'Chunky woodblock-print shapes, one ink colour, slight ink texture. No text, no letters, no kanji, no numbers.')


def make(job):
    name, prompt, size, px = job
    model = make.model
    res = G.call('/images/generations', {'model': model, 'prompt': prompt, 'size': size, 'quality': 'medium', 'n': 1})
    img = Image.open(io.BytesIO(base64.b64decode(res['data'][0]['b64_json']))).convert('RGB')
    img.thumbnail((px, px))
    img.save(OUT / f'{name}.jpg', 'JPEG', quality=78, optimize=True)
    return name


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--only'); a = ap.parse_args()
    only = set(a.only.split(',')) if a.only else None
    OUT.mkdir(parents=True, exist_ok=True)
    jobs = [(s['id'], stamp_prompt(s), '1024x1024', 384) for s in json.loads((ROOT / 'data' / 'rally.json').read_text(encoding='utf8'))]
    jobs.append(('map', MAP, '1024x1536', 1024))
    jobs = [j for j in jobs if (j[0] in only if only else not (OUT / f'{j[0]}.jpg').exists())]
    make.model = G.pick_model()
    print(len(jobs), 'pictures to draw')
    with ThreadPoolExecutor(4) as ex:
        for name in ex.map(lambda j: (lambda: make(j))() if True else None, jobs):
            print(' ', name)


if __name__ == '__main__':
    main()
