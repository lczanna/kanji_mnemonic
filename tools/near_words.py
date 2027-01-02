#!/usr/bin/env python3
"""
Words with close meanings, for the speed match (evening/games.js): data/near.json {word: [[close but different], [too close]]}.

"Close but different" (to borrow / to lend, kitchen / living room) makes a good wrong answer. "Too close" means the
other word's English would also be a fair answer, so the two are never on one board.
Meanings are compared with OpenAI embeddings, then a small model checks each pair. Only the deck's own words are sent.

  OPENAI_API_KEY=… python3 tools/near_words.py            # new words only; --fresh starts over
"""
import argparse, json, re, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gen_audio as A

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'data' / 'near.json'


def short(m):
    return re.sub(r'\s*\([^()]*[぀-ヿ一-鿿][^()]*\)', '', m).split(';')[0].strip() or m


def main():
    import numpy as np
    ap = argparse.ArgumentParser()
    ap.add_argument('--fresh', action='store_true'); ap.add_argument('--top', type=int, default=14)
    ap.add_argument('--model', default='gpt-4.1-mini'); a = ap.parse_args()
    words = json.loads((ROOT / 'vocab.json').read_text(encoding='utf8'))
    mean = {v['w']: short(v['m']) for v in words}
    near = {} if a.fresh or not OUT.exists() else json.loads(OUT.read_text(encoding='utf8'))
    ws = list(mean)
    def emb(part):
        d = json.loads(A.post('/embeddings', {'model': 'text-embedding-3-small', 'input': [mean[w] for w in part]}))
        return [x['embedding'] for x in d['data']]
    with ThreadPoolExecutor(6) as ex:
        E = np.array([x for p in ex.map(emb, [ws[i:i + 400] for i in range(0, len(ws), 400)]) for x in p], dtype='float32')
    E /= np.linalg.norm(E, axis=1, keepdims=True)
    sim = E @ E.T
    np.fill_diagonal(sim, -1)
    todo = [i for i, w in enumerate(ws) if w not in near]
    cand = {i: [int(j) for j in np.argsort(-sim[i])[:a.top]] for i in todo}

    def judge(part):
        text = '\n'.join(f'{n}. {ws[i]} ({mean[ws[i]]}): ' + ' | '.join(f'{k}={mean[ws[j]]}' for k, j in enumerate(cand[i])) for n, i in enumerate(part))
        ask = ('A learner sees a Japanese word and picks its English meaning. For each numbered word, list the letters k of the options that a teacher would ALSO have to accept '
               'as a correct meaning of that word (synonyms, same verb as transitive/intransitive when the English looks the same, broader or narrower words that fit). '
               'Options that are related but clearly different (opposites, other family members, other rooms, lend/borrow) are NOT listed. '
               'Answer as JSON: {"0": [k, ...], "1": [], ...} with every number present.\n' + text)
        for _ in range(3):
            try:
                d = json.loads(A.post('/chat/completions', {'model': a.model, 'temperature': 0, 'response_format': {'type': 'json_object'}, 'messages': [{'role': 'user', 'content': ask}]}))
                got = json.loads(d['choices'][0]['message']['content'])
                return {i: {int(k) for k in got[str(n)]} for n, i in enumerate(part)}
            except Exception as e:
                err = e
        raise err
    with ThreadPoolExecutor(16) as ex:
        for res in ex.map(judge, [todo[i:i + 20] for i in range(0, len(todo), 20)]):
            for i, same in res.items():
                near[ws[i]] = [[ws[j] for k, j in enumerate(cand[i]) if k not in same and sim[i, j] > 0.3][:8], [ws[j] for k, j in enumerate(cand[i]) if k in same]]
    # Too close in one direction is too close in both.
    for w, (_, same) in list(near.items()):
        for o in same:
            if o in near and w not in near[o][1]:
                near[o][1].append(w)
    for w, (ok, same) in near.items():
        near[w][0] = [o for o in ok if o not in same]
    OUT.write_text(json.dumps({w: near[w] for w in ws if w in near}, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
    print(len(todo), 'words compared;', sum(len(x[0]) for x in near.values()), 'close,', sum(len(x[1]) for x in near.values()), 'too close')


if __name__ == '__main__':
    main()
