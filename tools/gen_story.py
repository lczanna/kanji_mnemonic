#!/usr/bin/env python3
"""
The story played in the daily sessions (data/story.json): one picture per scene and a recording of every line.

  python3 tools/gen_story.py --pictures [--only s01,s02]   # images/story/<id>.jpg, 720 px wide
  python3 tools/gen_story.py --items                       # images/story/items.jpg: the lost objects (story.json "finds")
  python3 tools/gen_story.py --gloss                       # tap meanings and readings (story.json "gl"); lists words with none
  python3 tools/gen_story.py --faces --file data/team.json   # images/story/team-faces.jpg: who is speaking, one row
  python3 tools/gen_story.py --audio                       # speech/<id>.mp3, each character with one voice (run --gloss first)

--file data/team.json works on the data-team story instead (its scenes have sources to check, "look").

A line is [speaker, Japanese, English, {when}]: "when" ({"s01": 1}) shows it only after that choice, so a choice changes
later scenes. Keep scene ids (the learner's place in the story is stored by id) and add new scenes at the end.
Pictures show no Japanese writing. Never print or commit the OpenAI key.
"""
import argparse, base64, collections, io, json, re, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
ROOT = Path(__file__).resolve().parent.parent
PATH = ROOT / 'data' / 'story.json'
OUT = ROOT / 'images' / 'story'
STYLE = ('Warm, atmospheric hand-painted illustration for a cosy mystery picture book set in a small Japanese town {season}, soft watercolour and gouache textures, cinematic light, landscape format. '
         'Absolutely no text, letters, kanji, numbers or signs with writing. ')
# The traveller is the reader: always from behind with the hood up, so it can be anyone.
YOU = ('"The traveller" is an adult in a blue raincoat with the hood up and a backpack, seen only from behind, hair and face hidden. '
       'Nobody else wears blue. ')
ALONE = 'Show only the people described, and nobody in a raincoat. '


# The data-team story (data/team.json): a slick office thriller. The leader is the reader: seen from behind.
TEAM_STYLE = ('Modern cinematic Japanese animated-film still for a clever office thriller set in Tokyo, clean detailed line art, rich teal and amber light, expressive faces, landscape format. '
              'Absolutely no text, letters, kanji, numbers, captions or signs with writing; screens show only plain coloured shapes. ')
ALONE2 = 'Show only the people described. '
YOU2 = 'The team leader in the navy blazer, when mentioned, is an adult seen only from behind, face hidden. '
FACES = {'mina': 'a Japanese woman of 27 with a short black bob and round glasses, grey hoodie, dry half-smile', 'taka': 'a lean Japanese man of 60 with grey hair, a brown cardigan and a pencil behind his ear, calm knowing look',
         'arun': 'a cheerful Indian man of 24 with curly dark hair and a yellow hoodie, big grin', 'buchou': 'a worried Japanese man of 48 in a grey suit with a loosened tie, wiping his forehead',
         'shacho': 'a stern white-haired Japanese man of 65 in a dark three-piece suit', 'shira': 'an elegant Japanese person of 40 in a white suit with silver-rimmed glasses and slicked-back hair, a thin cold smile',
         'tencho': 'a warm sturdy Japanese woman of 50 in a green shop apron', 'reji': 'a friendly Japanese student of 20 in a green shop apron and cap', 'kyaku': 'a tired Japanese businessman of 50 holding a phone to his ear'}


# The word thieves of the boss fights (evening/games.js), one per session of the day.
BOSS = {
    'boss1': 'a small round mischievous ghost made of black ink with big shiny eyes and a cheeky grin, hugging an armful of glowing blank paper cards it has stolen, on a dark indigo background',
    'boss2': 'a sly old paper umbrella spirit with one big eye, one leg in a wooden sandal and a long tongue, juggling glowing blank paper cards, on a dark plum background',
    'boss3': 'a big fluffy night fox spirit with a lantern tail and a smug smile, sitting on a pile of glowing blank paper cards, on a dark teal background',
}
VOICE = {'n': 'sage', 'me': 'sage', 'mori': 'echo', 'hana': 'coral', 'man': 'ash', 'ken': 'ash', 'shop': 'shimmer',
         'driver': 'onyx', 'worker': 'ballad', 'chief': 'onyx',
         'aoki': 'shimmer', 'yuki': 'nova', 'lib': 'alloy', 'kuro': 'verse', 'oldhana': 'coral', 'cat': 'nova',
         'hana60': 'coral', 'oldken': 'ash', 'oldme': 'sage', 'con': 'ballad', 'sumi': 'verse', 'kasa': 'onyx', 'yoru': 'shimmer', 'off': 'alloy',
         'kid': 'nova', 'scon': 'nova', 'riku': 'echo', 'ooya': 'shimmer', 'baker': 'ballad', 'post': 'alloy',
         'mina': 'coral', 'taka': 'onyx', 'arun': 'ash', 'buchou': 'ballad', 'shacho': 'echo', 'shira': 'verse', 'tencho': 'shimmer', 'reji': 'nova', 'kyaku': 'alloy'}
MOOD = {'mina': '二十代の女性エンジニアらしく、少し皮肉っぽく、さばさばと', 'taka': '六十歳のベテラン社員らしく、低くゆっくり、意味ありげに', 'arun': '二十代の男性らしく、とても元気に、わくわくして', 'buchou': '四十代の部長らしく、慌てて、少し大げさに',
        'shacho': '六十代の社長らしく、低く、厳しく', 'shira': '自信のある営業の人らしく、なめらかに、少し冷たく', 'tencho': '五十代の店長の女性らしく、明るくていねいに', 'reji': '二十代のアルバイトの人らしく、明るく', 'kyaku': '五十代の男性らしく、電話で、疲れたように',
        'n': '静かなミステリーの語り手として、落ち着いて', 'me': '落ち着いた声で、自然な会話として', 'mori': '年配の駅員らしく、ていねいに、少し秘密がありそうに',
        'hana': '二十代の女性らしく、明るく親しみをこめて', 'man': '二十代の男性らしく、低く静かに', 'ken': '二十代の男性らしく、少し照れながら',
        'shop': '田舎のおばあさんらしく、やさしくゆっくり', 'driver': '陽気な中年の男性らしく、元気に', 'worker': '現場の中年の男性らしく、ぶっきらぼうに',
        'chief': '七十代のおじいさんらしく、温かくゆっくり', 'aoki': '七十代の女性の詩人らしく、少し皮肉っぽく、でも温かく',
        'yuki': '十歳の女の子らしく、元気に無邪気に', 'lib': '図書館の人らしく、静かに、少し冷たく', 'kuro': '五十代の会社の社長らしく、低く自信のある声で',
        'hana60': '六十代の女性らしく、温かく、少しさびしそうに', 'oldken': '六十代の男性の社長らしく、低く疲れた声で', 'oldme': '年を取った人らしく、ゆっくり、やさしく、ぼんやりと',
        'con': '列車の車掌らしく、とてもていねいに、少し不気味に', 'sumi': 'いたずらっ子のおばけらしく、元気に、くだけた感じで', 'kasa': '古い傘の妖怪のおじいさんらしく、のんびりと',
        'yoru': '千年生きた狐の女性らしく、つんとして、色っぽくなく上品に', 'off': '役所の人らしく、まじめに、事務的に', 'kid': '五歳くらいの男の子らしく、電話で甘えるように、元気に', 'scon': '五歳くらいの男の子らしく、少し心細そうに、でも一生懸命に',
        'riku': '二十代前半の新入社員らしく、元気に、少し慌てて', 'ooya': '七十代の口うるさい大家のおばあさんらしく、早口で、ぶっきらぼうに、でも温かく', 'baker': '商店街のパン屋のおじさんらしく、のんびりと、困ったように', 'post': '昔の郵便屋さんらしく、とてもていねいに、少し不思議に', 'cat': '気取った猫になりきって、ゆったりと、少し偉そうに', 'oldhana': '六十代の女性らしく、いたずらっぽく、温かく'}


def lines(s):
    return s['lines'] + [l for o in s.get('look', {}).get('of', []) for l in o.get('lines', []) + ([['n', *o['note']]] if o.get('note') else [])] + [l for c in s['choices'] for l in c['lines']] + s['end']


def labels(story):
    """Short Japanese texts of the data-team story: source titles, chart and table words."""
    out = []
    for s in story['scenes']:
        for o in s.get('look', {}).get('of', []):
            out += [o['ja'], o.get('title'), o.get('subj'), o.get('from'), *o.get('cols', []), *(c for r in o.get('rows', []) for c in r), *(b[0] for b in o.get('bars', [])), *(c[1] for c in o.get('code', []) if len(c) > 1)]
            out += [o.get('unit')] + [w for c in o.get('code', []) + o.get('sql', []) for w in re.findall(r'[\u3040-\u30ff\u4e00-\u9fff]+', c[0])]   # names inside a query: 売上, 日付
        out += [s['day'][0]] if s.get('day') else []
    return [t for t in out if t and not t[0].isdigit()] + ([story['chat']['t']] if story.get('chat') else [])


def found(story):
    """Lost objects and secret letters (story.json "finds"): the lines that are read and heard."""
    return [['n', *l[2:4]] for l in story.get('chat', {}).get('lines', [])] + [['n', *i['note']] for f in story.get('finds', []) for i in f['items']] + [l for f in story.get('finds', []) for l in f['lines']]


def pictures(story, only):
    import gen_images as G
    from PIL import Image
    OUT.mkdir(parents=True, exist_ok=True)
    todo = [s for s in story['scenes'] if (s['id'] in only if only else not (OUT / f"{s['id']}.jpg").exists())]
    todo += [{'id': 'letter-' + f['id'], 'art': f['art'], 'ch': 0} for f in story.get('finds', []) if (('letter-' + f['id']) in only if only else not (OUT / f"letter-{f['id']}.jpg").exists())]
    todo += [{'id': k, 'art': v, 'boss': 1} for k, v in BOSS.items() if (k in only if only else not (OUT / f'{k}.jpg').exists())]
    model = G.pick_model()

    def draw(s):
        try:
            res = G.call('/images/generations', {'model': model, 'prompt': 'Playful original Japanese folklore creature, bold storybook character art, centred, square format, no text, no letters. ' + s['art'] + '.' if s.get('boss') else TEAM_STYLE + ALONE2 + YOU2 + s['art'] + '.' if story.get('id') == 'team' else STYLE.format(season='in spring' if s['ch'] >= 13 else 'in early winter (no blossom, no flowers)') + (YOU if 'traveller' in s['art'] else ALONE) + 'Scene: ' + s['art'] + '.', 'size': '1024x1024' if s.get('boss') else '1536x1024', 'quality': 'medium', 'n': 1})
            img = Image.open(io.BytesIO(base64.b64decode(res['data'][0]['b64_json']))).convert('RGB')
            img.thumbnail((420, 420) if s.get('boss') else (720, 720))
            img.save(OUT / f"{s['id']}.jpg", 'JPEG', quality=74, optimize=True, progressive=True)
            return s['id'], None
        except Exception as e:
            return s['id'], str(e)[:200]
    with ThreadPoolExecutor(6) as ex:
        for id, err in ex.map(draw, todo):
            print(id, err or 'ok', flush=True)


def items(story, redo=False):
    """The lost objects, 240 px each, in one sheet (6 across): images/story/items.jpg."""
    import gen_images as G
    from PIL import Image
    all_ = [i for f in story['finds'] for i in f['items']]
    model = G.pick_model()

    def draw(i):
        for _ in range(3):
            try:
                res = G.call('/images/generations', {'model': model, 'prompt': 'One object on a plain dark navy background, centred, painted storybook illustration, soft warm light, no text, no letters, no numbers: ' + i['art'] + '.', 'size': '1024x1024', 'quality': 'medium', 'n': 1})
                return Image.open(io.BytesIO(base64.b64decode(res['data'][0]['b64_json']))).convert('RGB').resize((240, 240))
            except Exception as e:
                err = e
        raise err
    # Objects already on the sheet stay as they are (add new sets at the end of "finds"); --redo-items draws them all.
    old = Image.open(OUT / 'items.jpg') if (OUT / 'items.jpg').exists() and not redo else None
    have = story.get('itemsDrawn', 0) if old else 0
    sheet = Image.new('RGB', (6 * 240, (len(all_) + 5) // 6 * 240))
    if old:
        sheet.paste(old, (0, 0))
    with ThreadPoolExecutor(6) as ex:
        for n, im in enumerate(ex.map(draw, all_[have:]), have):
            sheet.paste(im, (n % 6 * 240, n // 6 * 240))
    sheet.save(OUT / 'items.jpg', 'JPEG', quality=78, optimize=True)
    story['itemsDrawn'] = len(all_)
    PATH.write_text(json.dumps(story, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
    print(len(all_) - have, 'objects drawn')


def faces(story):
    """Small portraits in one row, 160 px each, in the order of story["faces"]: images/story/team-faces.jpg."""
    import gen_images as G
    from PIL import Image
    model = G.pick_model()

    def draw(k):
        for _ in range(3):
            try:
                res = G.call('/images/generations', {'model': model, 'prompt': 'Head-and-shoulders portrait, face filling the frame, plain dark teal background, modern cinematic Japanese animated-film style, clean line art, no text: ' + FACES[k] + '.', 'size': '1024x1024', 'quality': 'low'})
                return Image.open(io.BytesIO(base64.b64decode(res['data'][0]['b64_json']))).convert('RGB').resize((160, 160))
            except Exception as e:
                err = e
        raise err
    sheet = Image.new('RGB', (160 * len(story['faces']), 160))
    with ThreadPoolExecutor(5) as ex:
        for n, im in enumerate(ex.map(draw, story['faces'])):
            sheet.paste(im, (n * 160, 0))
    sheet.save(OUT / 'team-faces.jpg', 'JPEG', quality=80, optimize=True)


def known_glosses():
    """Meanings already checked elsewhere in the app, by (dictionary form, its reading)."""
    seen = collections.defaultdict(collections.Counter)
    def add(gl):
        for words in (gl or {}).values():
            for w in words:
                seen[w[3], w[4]][w[5]] += 1
    for exs in json.loads((ROOT / 'examples.json').read_text(encoding='utf8')).values():
        for ex in exs:
            if len(ex) > 2 and isinstance(ex[2], list):
                add({0: ex[2]})
    for g in json.loads((ROOT / 'grammar.json').read_text(encoding='utf8')):
        add(g.get('gl'))
    best = {k: c.most_common(1)[0][0] for k, c in seen.items()}
    for v in json.loads((ROOT / 'vocab.json').read_text(encoding='utf8')):
        best.setdefault((v['w'], v['r']), v['m'])
    return best


def gloss(story):
    from sudachipy import dictionary, tokenizer
    tok, mode = dictionary.Dictionary().create(), tokenizer.Tokenizer.SplitMode.C
    hira = lambda s: ''.join(chr(ord(c) - 96) if 'ァ' <= c <= 'ヶ' else c for c in s)
    best, fix = known_glosses(), json.loads((ROOT / 'data' / 'story_gloss.json').read_text(encoding='utf8'))
    if story.get('id') == 'team':   # its own words and numbers on top
        own = json.loads((ROOT / 'data' / 'team_gloss.json').read_text(encoding='utf8'))
        fix = {**fix, **own, 'phrases': {**fix['phrases'], **own['phrases']}}
    gl, missing = {}, {}
    texts = labels(story) + [l[1] for s in story['scenes'] for l in lines(s)] + [c['ja'] for s in story['scenes'] for c in s['choices']] + [s['t'] for s in story['scenes']] + [l[1] for l in found(story)] + [f['t'] for f in story.get('finds', [])] + [i['ja'] for f in story.get('finds', []) for i in f['items']]
    for t in dict.fromkeys(texts):
        out, at, toks = [], 0, list(tok.tokenize(t, mode))
        for p in sorted(fix['phrases'], key=len, reverse=True):   # fixed readings and whole expressions first
            i = t.find(p)
            while i >= 0:
                if not any(i < w[0] + w[1] and w[0] < i + len(p) for w in out):
                    out.append([i, len(p), *fix['phrases'][p]])
                i = t.find(p, i + 1)
        taken = [(w[0], w[0] + w[1]) for w in out]
        for i, m in enumerate(toks):
            surf, start = m.surface(), at
            at += len(surf)
            pos = m.part_of_speech()
            if any(start < b and a < at for a, b in taken):
                continue
            if pos[0] not in ('名詞', '動詞', '形容詞', '形状詞', '副詞', '代名詞', '連体詞', '接続詞', '感動詞', '接尾辞') or (pos[0] == '動詞' and pos[1] == '非自立可能' and surf[0] in 'いしあくてなみ' and i and toks[i-1].surface() in ('て', 'で')):
                continue
            end = at
            for n in toks[i + 1:]:   # the inflection belongs to the word (書い + て, 思い出せ + ない)
                if not any(end < b and a < end + len(n.surface()) for a, b in taken) and n.part_of_speech()[0] == '助動詞' and pos[0] in ('動詞', '形容詞') and n.surface() not in ('です', 'でしょう', 'だ', 'らしい', 'よう'):
                    end += len(n.surface())
                else:
                    break
            lemma = m.dictionary_form()
            word = t[start:end]
            tail = word[len(surf):]
            reading = hira(m.reading_form()) + tail
            lr = hira(tok.tokenize(lemma, mode)[0].reading_form()) if len(tok.tokenize(lemma, mode)) == 1 else hira(m.reading_form())
            f = fix.get(f'{t}|{surf}') or (lemma == 'ある' and fix.get('ある')) or fix.get(surf) or fix.get(lemma)   # [reading, dictionary form, its reading, meaning], null = no gloss
            if f is None and (surf in fix or lemma in fix or f'{t}|{surf}' in fix):
                continue
            if f:
                out.append([start, end - start, (f[0] or hira(m.reading_form())) + tail, f[1] or lemma, f[2] or lr, f[3]])
            elif (lemma, lr) in best:
                out.append([start, end - start, reading, lemma, lr, best[lemma, lr]])
            else:
                missing.setdefault((lemma, lr), t)
        gl[t] = sorted(out)
    story['gl'] = gl
    return missing


def audio(story):
    import gen_audio as A
    import gen_speech as S
    idx_path = S.OUT / 'index.json'
    index = json.loads(idx_path.read_text(encoding='utf8'))
    gl = story['gl']
    want = {l[1]: l[0] for l in found(story)}
    want.update({l[1]: l[0] for s in story['scenes'] for l in lines(s)})
    todo = [t for t in want if t not in index or not (S.OUT / f'{index[t]}.mp3').exists()]

    def expect(t):
        out, pos = '', 0
        for w in gl[t]:
            out += A.reading(t[pos:w[0]]) + A.norm(w[2]); pos = w[0] + w[1]
        return out + A.reading(t[pos:])

    def rec(t):
        import difflib, re
        strip = lambda x: re.sub(r'[^一-鿿々ぁ-ゖァ-ヺー0-9]', '', x)
        # After two misreadings the voice gets the line in kana, with the readings the learner sees.
        kana, pos = '', 0
        for w in gl[t]:
            kana += t[pos:w[0]] + w[2]; pos = w[0] + w[1]
        kana += t[pos:]
        best = (-1, None, '')
        for take in range(4):
            spoken = t if take < 2 else kana
            try:
                mp3 = A.encode(A.to_pace(A.tts(spoken, VOICE[want[t]], A.BASE + MOOD[want[t]] + '話してください。'), spoken), 32)
                got = A.post('/audio/transcriptions', {'model': A.STT_MODEL, 'language': 'ja', 'response_format': 'text'}, files=mp3).decode()
            except Exception as e:
                got, mp3 = str(e)[:80], None
            score = difflib.SequenceMatcher(None, A.norm(expect(t)), A.reading(strip(got)), autojunk=False).ratio() if mp3 else 0
            if score > best[0]:
                best = (score, mp3, got.strip())
            if score >= 0.93:
                break
        return t, *best
    print(len(todo), 'lines to record')
    with ThreadPoolExecutor(8) as ex:
        for t, score, mp3, got in ex.map(rec, todo):
            if mp3:
                (S.OUT / f'{S.clip_id(t)}.mp3').write_bytes(mp3)
                index[t] = S.clip_id(t)
            if score < 0.93:
                print(f'{score:.2f} {t} | {got}', flush=True)
    idx_path.write_text(json.dumps(index, ensure_ascii=False), encoding='utf8')


def main():
    ap = argparse.ArgumentParser()
    for f in ('pictures', 'items', 'faces', 'gloss', 'audio'):
        ap.add_argument('--' + f, action='store_true')
    ap.add_argument('--only', default='')
    ap.add_argument('--file', default='data/story.json')
    a = ap.parse_args()
    global PATH
    PATH = ROOT / a.file
    story = json.loads(PATH.read_text(encoding='utf8'))
    if a.pictures:
        pictures(story, set(filter(None, a.only.split(','))))
    if a.items:
        items(story)
    if a.faces:
        faces(story)
    if a.gloss:
        for (w, r), t in gloss(story).items():
            print(w, r, '|', t)
        PATH.write_text(json.dumps(story, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
    if a.audio:
        audio(story)


if __name__ == '__main__':
    main()
