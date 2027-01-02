#!/usr/bin/env python3
"""
Copy the memory hooks in data/word_mnemonics.json into vocab.json (field "mn"), shown on word cards, and the
"don't confuse" notes in data/word_twins.json (field "nc": {other, note}) for words that sound almost the same.
Edit the hooks there and rerun; a word without a hook simply shows none.
A kanji's own kun word (連れる for 連, whose story ends "… ^Two Rails^ … (つれる).") instead gets that sentence as
its hook and "ki": the kanji, whose picture it shows, so the word and the kanji share one mnemonic.

  python3 tools/add_word_hooks.py
"""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def kun_hooks(vocab):
    """word -> (the kanji story's kun sentence, kanji) for each kanji whose story teaches that word's reading."""
    by_w = {v['w']: v for v in vocab}
    cards = json.loads((ROOT / 'kanji.json').read_text(encoding='utf8'))['cards']
    out = {}
    for c in cards:
        story = c.get('story', '')
        # each sound-alike with the (かな) after it; a story can teach two kun readings (着: きる and つく)
        hooks = []
        for m in re.finditer(r'\^[^^]+\^', story):
            at = m.start()
            rm = re.compile(r'\(([\u3041-\u3096]+)\)').search(story, m.end())
            if not rm:
                continue
            # the sentence holding the sound-alike: from the sentence break before it to the one after its (かな)
            starts = [x.end() for x in re.finditer(r"[.!?]'?\s+(?=[A-Z'^~])", story[:at + 1])]
            start = starts[-1] if starts else 0
            close = rm.end() - 1
            end = re.search(r"[.!?]'?(?=\s|$)|$", story[close:])
            sent = story[start:close + end.end()].strip()
            sent = re.sub(r'\[([^\]]+)\]', r'\1', sent)   # [part] links belong to the kanji card
            hooks.append((rm.group(1), sent))
        # the kanji's own kun words, exactly as the dictionary gives them (着: 着る, 着く)
        kun = {c['kanji'] + k.strip('-').split('.', 1)[1] if '.' in k else c['kanji']: k.strip('-').replace('.', '')
               for k in c.get('kun', []) if not k.endswith('-')}
        first = True
        for e in c.get('vocab', []):
            v = by_w.get(e['w'])
            # the kanji plus kana only (連れる, 七つ, 表), read as the story says
            if not (v and e['r'] == v['r'] and re.fullmatch(re.escape(c['kanji']) + r'[\u3041-\u3096々]*', v['w'])):
                continue
            fit = [h for h in hooks if v['r'].startswith(h[0])]
            # the first such word may extend the reading (七つ); the others must be a kun word itself, so
            # 赤ちゃん or 基づく keep their own hook (baby, based on)
            if fit and v['w'] not in out and (first or kun.get(v['w']) == v['r']):
                out[v['w']] = (max(fit, key=lambda h: len(h[0]))[1], c['kanji'])
                first = False
    return out


def shared(vocab, taken):
    """word -> (kanji, the story's sentence with its sound, connecting line) for every other word written with one kanji
    that is read as that kanji's story teaches: 正 せい (the Sailor is in the story), 動かす (うご, as in 動く). One character, one
    picture, one story: a second set for the same character only competes with the first. Field "kp", not "ki": the app
    takes a "ki" word as learned with its kanji, and knowing 動 is not knowing 動かす."""
    hira = lambda s: ''.join(chr(ord(c) - 96) if 'ァ' <= c <= 'ヶ' else c for c in s)
    K = {c['kanji']: c for c in json.loads((ROOT / 'kanji.json').read_text(encoding='utf8'))['cards']}
    own = json.loads((ROOT / 'data' / 'word_mnemonics.json').read_text(encoding='utf8'))
    bridge = json.loads((ROOT / 'data' / 'word_bridges.json').read_text(encoding='utf8'))
    out = {}
    for v in vocab:
        w, hs = v['w'], re.findall(r'[\u3400-\u9fff々]', v['w'])
        if w in taken or len(hs) != 1 or hs[0] not in K or w[0] != hs[0] or not v.get('r'):
            continue
        k, tail = K[w[0]], w[1:]
        if tail and not v['r'].endswith(hira(tail)):
            continue
        stem = v['r'][:len(v['r']) - len(tail)] if tail else v['r']
        said = {s['r']: s['hook'] for s in k.get('sound', [])}
        on = next((h for r, h in said.items() if r != hira(r) and hira(r) == stem), None)
        kun = next((x.strip('-') for x in k.get('kun', []) if x.strip('-').split('.')[0] == stem and x.strip('-').replace('.', '') in said), None)
        if not on and not kun:
            continue
        hook = on or said[kun.replace('.', '')]
        hook = re.sub(r'\s*\([^)]*\)', '', hook)   # "Echo (cave echo nymph)" is Echo in the story
        if hook not in k['story']:
            continue
        sent = next((s for s in re.split(r"(?<![MD]r\.)(?<=[.!?])\s+(?=[A-Z'~^\[])", k['story']) if hook in s), k['story'])
        mean = re.sub(r'\s*\([^)]*\)|~', '', v['m'].split(';')[0]).strip(' ,')
        mean = ', '.join(x.strip() for x in mean.split(',')[:2]) or v['m']
        old = own.get(w, '')
        if w in bridge:
            line = bridge[w]
        elif not tail and (on or '.' not in kun):
            line = ''   # the word is what the kanji means
        elif old.startswith('Built from') and not re.search(r'[~^]', old):
            line = old
        elif kun:
            line = f"The same {stem} as in {w[0]}{kun.split('.')[1] if '.' in kun else ''}: {{{mean}}}."
        else:
            line = f"{stem} again, from the story ({hook}): {{{mean}}}."
        out[w] = (w[0], re.sub(r'\[([^\]]+)\]', r'\1', sent), line)
    return out


def main():
    hooks = json.loads((ROOT / 'data' / 'word_mnemonics.json').read_text(encoding='utf8'))
    path = ROOT / 'vocab.json'
    vocab = json.loads(path.read_text(encoding='utf8'))
    words = {v['w'] for v in vocab}
    missing = [w for w in hooks if not w.startswith('_') and w not in words]
    assert not missing, f'hooks for words not in the deck: {missing}'
    n = 0
    for v in vocab:
        if v['w'] in hooks:
            v['mn'] = hooks[v['w']]; n += 1
        else:
            v.pop('mn', None)
    kun = kun_hooks(vocab)
    for v in vocab:
        if v['w'] in kun:
            v['mn'], v['ki'] = kun[v['w']]
        else:
            v.pop('ki', None)
    for v in vocab:
        v.pop('kp', None); v.pop('br', None)
    same = shared(vocab, {v['w'] for v in vocab if v.get('ki')})
    for v in vocab:
        if v['w'] in same:
            v['kp'], v['mn'], line = same[v['w']]
            if line:
                v['br'] = line
    print(f'{len(same)} more words show their kanji\'s picture and story')
    print(f'{len(kun)} words share their kanji\'s sound-alike')
    # "fa": a word stored as mixed (shown in kana) whose kanji are now all in the deck; the app shows it in kanji
    # once the learner has those kanji.
    deck = {c['kanji'] for c in json.loads((ROOT / 'kanji.json').read_text(encoding='utf8'))['cards']}
    for v in vocab:
        if v.get('f') == 'mixed' and '々' not in v['w'] and all(ch in deck for ch in v['w'] if re.match(r'[\u3400-\u9fff]', ch)):
            v['fa'] = 1
        else:
            v.pop('fa', None)
    twins = json.loads((ROOT / 'data' / 'word_twins.json').read_text(encoding='utf8')) if (ROOT / 'data' / 'word_twins.json').exists() else {}
    assert all(w in words and all(o in words for o in t['other'].split('・')) for w, t in twins.items()), 'twins for words not in the deck'
    for v in vocab:
        if v['w'] in twins:
            v['nc'] = {k: x for k, x in twins[v['w']].items() if k != 'picture'}   # the scene is only for gen_images.py --pairs
        else:
            v.pop('nc', None)
    path.write_text(json.dumps(vocab, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
    print(f'{n} words have a memory hook')


if __name__ == '__main__':
    main()
