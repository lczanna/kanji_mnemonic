#!/usr/bin/env python3
"""
Readings for the Japanese sentences of the scenes, mysteries, journal pages and stamp postcards (evening/*.js "ja",
data/rally.json "ja"), so the app prints furigana over kanji you don't know well yet, as it does everywhere else.
Without it a word you study by sound (故障 こしょう) appeared in bare kanji.

  python3 tools/scene_ruby.py        # writes data/ruby.json: {sentence: [[start, length, reading], ...]}

Readings come from Sudachi; FIX holds the ones it gets wrong, checked by hand.
"""
import json, re, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from order_ruby import kanji_runs  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
# Readings Sudachi gets wrong here, checked by hand: for a kanji run anywhere, or (part of the sentence, run).
ANY = {'私': 'わたし', '富士山': 'ふじさん', '日本': 'にほん', '町中': 'まちじゅう', '園': 'えん'}
HERE = {('フォークが二本', '本'): 'ほん', ('二本とも', '本'): 'ほん', ('船が通った', '通'): 'とお', ('箱には歯', '箱'): 'はこ', ('木の箱', '箱'): 'はこ',
        ('片道で十分', '十分'): 'じゅっぷん', ('友達と十分', '十分'): 'じゅっぷん', ('金のしゃちほこ', '金'): 'きん', ('看板の下', '下'): 'した',
        ('木の下', '下'): 'した', ('約10分', '分'): 'ぷん', ('30分', '分'): 'ぷん', ('一日中', '中'): 'じゅう', ('一分後', '一'): 'いっ', ('一分後', '分'): 'ぷん',
        ('茶畑', '畑'): 'ばたけ'}


def main():
    texts = []
    for f in sorted((ROOT / 'evening').glob('*.js')):
        texts += re.findall(r"\bja:\s*'((?:[^'\\]|\\.)*)'", f.read_text(encoding='utf8'))
    texts += [s['ja'] for s in json.loads((ROOT / 'data' / 'rally.json').read_text(encoding='utf8'))]
    out = {}
    for t in dict.fromkeys(x.replace("\\'", "'") for x in texts):
        def fix(k, r):
            for (part, run), to in HERE.items():
                if run == k and part in t:
                    return to
            return ANY.get(k, r)
        runs = [[s, n, fix(t[s:s + n], r)] for s, n, r in kanji_runs(t)]
        if runs:
            out[t] = runs
    (ROOT / 'data' / 'ruby.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
    print(len(out), 'sentences with readings')


if __name__ == '__main__':
    main()
