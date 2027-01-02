#!/usr/bin/env python3
"""
Which hook each memory picture was drawn from (data/hook_pictures.json), so a picture never stays behind when its hook
is rewritten (黙る showed a monk long after its hook became a kangaroo). tests/regression.mjs fails when they differ.

  python3 tools/hook_pictures.py              # list pictures whose hook has changed since
  python3 tools/hook_pictures.py --accept 黙る,告,g:hazu   # looked at it: the picture still fits the new wording

tools/gen_images.py records every picture it draws. Hooks waiting to be drawn are in data/hook_queue.json.
"""
import hashlib, json, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'data' / 'hook_pictures.json'
load = lambda p: json.loads((ROOT / p).read_text(encoding='utf8'))


def hooks():
    """{key: hash of the text the picture shows}, for every card with its own picture."""
    h = lambda t: hashlib.sha1(t.encode()).hexdigest()[:10]
    out = {k['kanji']: h(k['story']) for k in load('kanji.json')['cards'] if k.get('image') and k.get('story')}
    out.update({'v:' + v['w']: h(v['mn']) for v in load('vocab.json') if v.get('img') and v.get('mn') and not v.get('kp')})   # a kp word shows its kanji's picture
    out.update({'g:' + g['id']: h(g['mn']['hook']) for g in load('grammar.json') if g.get('img') and (g.get('mn') or {}).get('hook')})
    return out


def accept(keys=None):
    now, old = hooks(), json.loads(OUT.read_text(encoding='utf8')) if OUT.exists() else {}
    keep = {k: (h if keys is None or k in keys or k not in old else old[k]) for k, h in now.items()}
    OUT.write_text(json.dumps(keep, ensure_ascii=False, separators=(',', ':')), encoding='utf8')


if __name__ == '__main__':
    if '--accept' in sys.argv:
        ks = sys.argv[sys.argv.index('--accept') + 1].split(',')
        accept(set(ks) | {'v:' + k for k in ks})
    elif '--all' in sys.argv:
        accept()
    old = json.loads(OUT.read_text(encoding='utf8')) if OUT.exists() else {}
    bad = [k for k, h in hooks().items() if old.get(k) != h]
    print(f'{len(bad)} pictures with a changed hook', ' '.join(bad))
