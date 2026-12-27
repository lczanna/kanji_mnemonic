#!/usr/bin/env python3
"""
Study order, second pass: everyday words first (迷惑, 順番, 思い出), news words later (法案, 任命).

    pip install wordfreq
    python3 tools/rank_everyday.py      # after tools/rank_by_level.py

"p" is renumbered. Words of the JLPT N3 list come first, then very common words the lists miss (src "common"), then
N5/N4 words, then the rest. Inside a group, half of a word's place comes from the example-sentence corpus (the order it
already has: rank_vocab.py) and half from how often it appears in subtitles, the web, books and Twitter (wordfreq;
a word it lists in several pieces, like 引っ越し先, keeps its corpus place).
Words in data/everyday.txt
(picked by hand: home, food, work, travel, feelings, the things N3 dialogues are about) move up a third of the list. Progress is keyed by word, so reordering is safe. Running it twice moves words again, so rank_vocab.py goes first.
"""
import json
from pathlib import Path

from wordfreq import get_frequency_dict

ROOT = Path(__file__).resolve().parent.parent


def main():
    path = ROOT / 'vocab.json'
    vocab = json.loads(path.read_text(encoding='utf8'))
    group = lambda v: 0 if v.get('jl') == 'n3' else 1 if v.get('src') == 'common' else 2 if v.get('jl') in ('n5', 'n4') else 3
    daily = set((ROOT / 'data' / 'everyday.txt').read_text(encoding='utf8').split())
    freq = get_frequency_dict('ja')
    order = []
    for g in range(4):
        words = sorted((v for v in vocab if group(v) == g), key=lambda v: v.get('p', 9999))
        old = {v['w']: i for i, v in enumerate(words)}
        # Verbs are compared with verbs: running text holds their inflected forms, so the dictionary form looks rarer than it is.
        place = {}
        for verb in (True, False):
            some = [v for v in words if v['m'].startswith('to ') == verb]
            known = sorted((v for v in some if v['w'] in freq), key=lambda v: -freq[v['w']])
            place |= {v['w']: i * len(words) / len(known) for i, v in enumerate(known)}
        score = lambda v: (old[v['w']] + place.get(v['w'], old[v['w']])) / 2 - (len(words) / 3 if v['w'] in daily else 0)
        order += sorted(words, key=lambda v: (score(v), old[v['w']]))
        print(f'group {g}: {len(words)} words')
    for i, v in enumerate(order):
        v['p'] = i + 1
    path.write_text(json.dumps(vocab, ensure_ascii=False, separators=(',', ':')), encoding='utf8')


if __name__ == '__main__':
    main()
