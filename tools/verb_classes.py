#!/usr/bin/env python3
"""
Verb class of each verb in vocab.json, from JMdict, saved as "vc": the conjugation drill (活用) builds every form from it.

  "1"     ichidan (食べる, 見る)                "5k", "5g", "5s", "5t", "5n", "5b", "5m", "5r", "5u"   godan, by last kana
  "5k-s"  行く (行って, 行った)                  "5r-i"  ある (ない)          "5aru"  くださる, いらっしゃる (ください)
  "k"     来る                                  "s"     する and 〜する written as one verb (勉強する)

Nouns that take する (勉強) and the rarer classes (愛する, 問う) get no class and stay out of the drill.

  python3 tools/verb_classes.py JMdict_e.gz      # after adding words
"""
import gzip, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
kata2hira = lambda s: ''.join(chr(ord(c) - 0x60) if 'ァ' <= c <= 'ヶ' else c for c in s)
CLASS = {'v1': '1', 'v1-s': '1', 'v5k': '5k', 'v5g': '5g', 'v5s': '5s', 'v5t': '5t', 'v5n': '5n', 'v5b': '5b', 'v5m': '5m',
         'v5r': '5r', 'v5u': '5u', 'v5k-s': '5k-s', 'v5r-i': '5r-i', 'v5aru': '5aru', 'vk': 'k', 'vs-i': 's'}
# The kana each class's dictionary form ends with: a class that doesn't fit the word is a dictionary slip.
ENDS = {'1': 'る', '5k': 'く', '5g': 'ぐ', '5s': 'す', '5t': 'つ', '5n': 'ぬ', '5b': 'ぶ', '5m': 'む', '5r': 'る', '5u': 'う',
        '5k-s': 'く', '5r-i': 'る', '5aru': 'る', 'k': 'くる', 's': 'する'}


def main():
    by = {}
    for e in re.finditer(r'<entry>(.*?)</entry>', gzip.open(sys.argv[1]).read().decode(), re.S):
        e = e.group(1)
        pos = [p for p in re.findall(r'<pos>&([^;]+);</pos>', e) if p in CLASS]
        if not pos:
            continue
        kebs = re.findall(r'<keb>([^<]+)<', e)
        rebs = [kata2hira(r) for r in re.findall(r'<reb>([^<]+)<', e)]
        for w in kebs + rebs:
            for r in rebs:
                by.setdefault((w, r), CLASS[pos[0]])
    path = ROOT / 'vocab.json'
    vocab = json.loads(path.read_text(encoding='utf8'))
    n = 0
    for v in vocab:
        r = kata2hira(v['r'])
        c = by.get((v['w'], r))
        if c and r.endswith(ENDS[c]) and not v['w'].startswith('〜'):
            v['vc'] = c; n += 1
        else:
            v.pop('vc', None)
    path.write_text(json.dumps(vocab, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
    print(f'{n} verbs have a class')


if __name__ == '__main__':
    main()
