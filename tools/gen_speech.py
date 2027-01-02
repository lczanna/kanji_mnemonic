#!/usr/bin/env python3
"""
Recorded audio for the ▶ buttons: the most useful words and sentences, spoken by OpenAI's neural voices in place
of the phone's (better pitch accent and readings, and several different voices to get used to).

What's recorded: every word, the example sentences of the top 1,200 words, and the grammar examples, fill-in answers and
ordering sentences. Each clip is speech/<id>.mp3 (id = hash of the text the app speaks); speech/index.json maps that
text to the id. Clips are checked like the listening items (transcribed back and compared with the reading).

  python3 tools/gen_speech.py --plan         # how many clips, characters and estimated minutes
  python3 tools/gen_speech.py --run          # record everything not yet recorded
  python3 tools/gen_speech.py --accent [--max-len 6]   # find clips that sound foreign and record them again

Sentences: the voice guesses a reading from the kanji and sometimes guesses wrong (古家 as こいえ, not ふるや). The tap
meanings hold the checked reading of every word, so --readings JMdict_e.gz transcribes each recorded sentence, compares it
with those readings and records the wrong ones again with the words that have more than one reading written in kana.

  python3 tools/gen_speech.py --readings JMdict_e.gz   # find misread sentences and record them again

A short word gives the voice little to go on, and some takes come out with an English accent (留学 as "view docker").
Every take is now checked twice: read back in Japanese (the right word), and heard by a second recogniser that
names the language: a take it hears as English is recorded again with another voice (up to 5 takes). A word with
no good take is left to the phone's own Japanese voice.
"""
import argparse, hashlib, json, random, re, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gen_audio as A  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'speech'
FOCUS = 1200
# Same rule as the app's sayText: compounds read from their kanji, single kanji and ambiguous words from kana.
SAY_KANA = set('今日 明日 明後日 一昨日 日本 昨夜 大人 上手 下手 人気 今年 生物 最中 大家 市場 風車 色紙 一行 心中 工夫 見物 仮名 目下 十分 分別 上下 大事 一寸 大分 後生 寒気 上着'.split())
KANJI = re.compile(r'[一-鿿々]')


def say_text(w, r):
    n = len(KANJI.findall(w))
    if n >= 2 and w not in SAY_KANA and not re.search('[一二三四五六七八九十百千万何]', w):
        return w
    if n and KANJI.match(w[-1]):
        return re.sub(r'([おこごそぞとどのほぼぽもよろょ])う', r'\1ー', r)
    return r


def plan():
    vocab = json.loads((ROOT / 'vocab.json').read_text(encoding='utf8'))
    examples = json.loads((ROOT / 'examples.json').read_text(encoding='utf8'))
    grammar = json.loads((ROOT / 'grammar.json').read_text(encoding='utf8'))
    texts = []
    for v in sorted(vocab, key=lambda v: v.get('p', 9999))[:FOCUS]:
        texts.append(say_text(v['w'], v['r']))
        texts += [ex[0] for ex in examples.get(v['w'], [])]
    # The other words too (word only): the phone's voice can misread a compound (上京 as かみぎょう).
    texts += [say_text(v['w'], v['r']) for v in sorted(vocab, key=lambda v: v.get('p', 9999))[FOCUS:]]
    for g in grammar:
        texts += [x['ja'] for x in g['examples']]
        texts += [f['q'].replace('（　）', f['choices'][f['answer']]) for f in g['fill']]
        o = g.get('order')
        if o:
            texts.append(o['before'] + ''.join(o['chunks']) + o['after'])
    return list(dict.fromkeys(t for t in texts if t))


# Checked readings of every word in the sentences: the tap meanings ([start, length, reading, …]).
_gl = None
def sentence_gl():
    global _gl
    if _gl is None:
        _gl = {}
        for exs in json.loads((ROOT / 'examples.json').read_text(encoding='utf8')).values():
            for ex in exs:
                if len(ex) > 2 and isinstance(ex[2], list):
                    _gl[ex[0]] = ex[2]
        for g in json.loads((ROOT / 'grammar.json').read_text(encoding='utf8')):
            _gl.update(g.get('gl') or {})
            for f in g['fill']:   # the sentence with its blank filled: words after the blank move along
                ans, at = f['choices'][f['answer']], f['q'].find('（　）')
                if f['q'] in _gl and at >= 0:
                    _gl[f['q'].replace('（　）', ans)] = [[t[0] + (len(ans) - 3 if t[0] > at else 0)] + t[1:] for t in _gl[f['q']] if not at <= t[0] < at + 3]
    return _gl


def expected(text):
    """The sentence read with the checked readings (words) and Sudachi (the kana and anything between)."""
    gl = sentence_gl().get(text)
    if not gl:
        return None
    out, pos = '', 0
    for t in sorted(gl):
        if t[0] < pos:
            continue
        out += A.reading(text[pos:t[0]]) + A.norm(t[2]); pos = t[0] + t[1]
    return out + A.reading(text[pos:])


_alt = None
def spoken_kana(text, jm):
    """The sentence with every word that has more than one reading written in kana (its checked reading)."""
    global _alt
    if _alt is None:
        import gzip, collections
        _alt = collections.defaultdict(set)
        for e in re.finditer(r'<entry>(.*?)</entry>', gzip.open(jm).read().decode(), re.S):
            kebs = re.findall(r'<keb>([^<]+)<', e.group(1))
            for r in re.finditer(r'<r_ele>(.*?)</r_ele>', e.group(1), re.S):
                reb = re.search(r'<reb>([^<]+)<', r.group(1)).group(1)
                for k in re.findall(r'<re_restr>([^<]+)<', r.group(1)) or kebs:
                    _alt[k].add(reb)
    gl = sentence_gl().get(text) or []
    out, pos = '', 0
    for t in sorted(gl):
        if t[0] < pos:
            continue
        w = text[t[0]:t[0] + t[1]]
        many = KANJI.search(w) and (len(_alt.get(w, ())) != 1 or len(_alt.get(t[3], ())) > 1)
        out += text[pos:t[0]] + (t[2] if many else w); pos = t[0] + t[1]
    return out + text[pos:]


def clip_id(text):
    return hashlib.sha1(text.encode()).hexdigest()[:12]


# For single words: shimmer was heard as English most often, so it reads sentences only.
WORD_VOICES = ['ash', 'echo', 'onyx', 'coral', 'nova']
NATIVE = '東京出身の日本語ネイティブのアナウンサーとして、外国語のなまりのない自然な標準語の発音とアクセントで読んでください。'
TAKES = 5


def language(mp3):
    """The language a recogniser hears in the clip, without being told ('japanese', 'english', ...)."""
    return json.loads(A.post('/audio/transcriptions', {'model': 'whisper-1', 'response_format': 'verbose_json'}, files=mp3).decode()).get('language')


def shape(mp3):
    """(seconds of speech, longest pause inside it): a word said twice, or cut in two, has a pause or runs long."""
    import subprocess
    import numpy as np
    a = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', '-', '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], input=mp3, capture_output=True).stdout, dtype='<i2').astype('float32')
    k = len(a) // 320
    e = np.sqrt((a[:k * 320].reshape(k, 320) ** 2).mean(1)) if k else np.zeros(1)
    on = np.where(e > max(e.max() * 0.06, 60))[0]
    return ((on[-1] - on[0] + 1) * .02, (np.diff(on).max() - 1) * .02 if len(on) > 1 else 0) if len(on) else (0, 0)


def broken(reading, mp3):
    """今度 came out as 今、今度 and 多分 was said twice; the recogniser let both pass."""
    long, gap = shape(mp3)
    mora = len(re.sub('[ゃゅょぁぃぅぇぉャュョァィゥェォ]', '', reading))
    return gap >= (0.42 if re.search('[っッ]', reading) else 0.24) or long > 0.34 + 0.24 * mora


def record(text, spoken=None):
    """Takes in different voices until one is read back right and heard as Japanese; the best take is kept."""
    cid = clip_id(text)
    r = random.Random(cid)
    short = len(text) <= 6
    voices = WORD_VOICES[:] if short else A.MALE + A.FEMALE
    r.shuffle(voices)
    spoken = (spoken or text).replace('明日', 'あした')
    best = (-1, 0, '', None)
    try:
        for take in range(TAKES):
            voice = voices[take % len(voices)]
            style = A.BASE + (NATIVE if short else r.choice(A.MOODS))
            wav = A.to_pace(A.tts(spoken, voice, style), spoken) if not short else A.tts_wav(spoken, voice, style)
            mp3 = A.encode(wav, 32)
            score, txt = check(spoken, mp3)
            ja = language(mp3) == 'japanese'
            whole = not short or not broken(spoken, mp3)
            rank = (score >= 0.8) + ja + 2 * whole + score / 10
            if rank > best[0]:
                best = (rank, score, txt, mp3)
            if score >= 0.8 and ja and whole:
                break
        rank, score, txt, mp3 = best
        (OUT / f'{cid}.mp3').write_bytes(mp3)
        return text, cid, score if rank >= 4 else min(score, 0.79), txt + ('' if rank >= 4 else ' (sounds foreign, or broken in two)'), None
    except Exception as e:
        return text, cid, 0, '', str(e)


def heard_foreign(text):
    """An existing clip a recogniser hears as another language than Japanese."""
    try:
        return text, language((OUT / f'{clip_id(text)}.mp3').read_bytes()) != 'japanese'
    except Exception:
        return text, False


def check(text, mp3):
    import difflib
    txt = A.post('/audio/transcriptions', {'model': A.STT_MODEL, 'language': 'ja', 'response_format': 'text'}, files=mp3).decode()
    strip = lambda t: re.sub(r'[^一-鿿々ぁ-ゖァ-ヺー]', '', t)
    return difflib.SequenceMatcher(None, A.reading(strip(text)), A.reading(strip(txt)), autojunk=False).ratio(), txt.strip()


def main():
    ap = argparse.ArgumentParser()
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument('--plan', action='store_true'); g.add_argument('--run', action='store_true')
    g.add_argument('--accent', action='store_true', help='find recorded clips that sound foreign and record them again')
    g.add_argument('--readings', metavar='JMDICT', help='find sentences read with a wrong reading and record them again')
    g.add_argument('--broken', action='store_true', help='find single words said twice or cut in two and record them again')
    ap.add_argument('--redo', metavar='FILE', help='with --run or --readings: record exactly these texts (a JSON list) and nothing else')
    ap.add_argument('--max-len', type=int, default=0, help='--accent: only texts up to this many characters')
    ap.add_argument('--limit', type=int, default=0)
    ap.add_argument('--workers', type=int, default=6)
    ap.add_argument('--drop-weak', action='store_true', help="keep clips that didn't pass the check out of the index")
    a = ap.parse_args()
    texts = plan()
    if a.plan:
        chars = sum(map(len, texts))
        print(f'{len(texts)} clips, {chars} characters, about {chars / 6.5 / 60 * 1.3:.0f} minutes of audio')
        return
    OUT.mkdir(exist_ok=True)
    idx_path = OUT / 'index.json'
    index = json.loads(idx_path.read_text(encoding='utf8')) if idx_path.exists() else {}
    todo = [t for t in texts if t not in index or not (OUT / f'{index[t]}.mp3').exists()]
    if a.redo and a.run:   # just these texts (about 870 others are left out on purpose: they never passed the check)
        todo = json.loads(Path(a.redo).read_text(encoding='utf8'))
    spoken = {}
    if a.readings:
        def misread(t):
            want = expected(t)
            try:
                got = A.post('/audio/transcriptions', {'model': A.STT_MODEL, 'language': 'ja', 'response_format': 'text'},
                             files=(OUT / f'{index[t]}.mp3').read_bytes()).decode()
            except Exception:
                return t, False
            import difflib
            strip = lambda x: re.sub(r'[^一-鿿々ぁ-ゖァ-ヺー0-9]', '', x)
            return t, difflib.SequenceMatcher(None, want, A.reading(strip(got)), autojunk=False).ratio() < 0.9
        scan = [t for t in index if len(t) > 6 and expected(t) and (OUT / f'{index[t]}.mp3').exists()]
        with ThreadPoolExecutor(a.workers) as pool:
            todo = json.loads(Path(a.redo).read_text(encoding='utf8')) if a.redo else [t for t, bad in pool.map(misread, scan) if bad]
        spoken = {t: spoken_kana(t, a.readings) for t in todo}
        print(f'{len(todo)} of {len(scan)} sentences misread: {" / ".join(todo[:10])}')
    if a.accent:
        scan = [t for t in index if (OUT / f'{index[t]}.mp3').exists() and (not a.max_len or len(t) <= a.max_len)]
        with ThreadPoolExecutor(a.workers) as pool:
            todo = [t for t, bad in pool.map(heard_foreign, scan) if bad]
        print(f'{len(todo)} of {len(scan)} clips sound foreign: {" ".join(todo[:30])}')
    if a.broken:   # (or exactly the words in --redo); kanji words are said from their kana
        vocab = json.loads((ROOT / 'vocab.json').read_text(encoding='utf8'))
        read = {v['w']: v['r'] for v in vocab}
        scan = [t for t in index if len(t) <= 12 and not re.search('[。、？！「」]', t) and (OUT / f'{index[t]}.mp3').exists()]
        with ThreadPoolExecutor(a.workers) as pool:
            bad = list(pool.map(lambda t: broken(read.get(t, t), (OUT / f'{index[t]}.mp3').read_bytes()), scan))
        todo = json.loads(Path(a.redo).read_text(encoding='utf8')) if a.redo else [t for t, b in zip(scan, bad) if b]
        spoken = {t: re.sub('([おこごそぞとどのほぼぽもよろょ])う', r'\1ー', read[t]) for t in todo if t in read and re.search('[一-鿿]', t)}
        print(f'{len(todo)} of {len(scan)} words said twice or cut in two: {" ".join(todo)}')
    if a.limit:
        todo = todo[:a.limit]
    print(f'{len(todo)} to record')
    weak = {}
    with ThreadPoolExecutor(a.workers) as pool:
        for n, (text, cid, score, txt, err) in enumerate(pool.map(lambda t: record(t, spoken.get(t)), todo), 1):
            if err or score < 0.8:
                weak[text] = {'score': round(score, 3), 'heard': txt, 'error': err}
            if not err and (score >= 0.8 or not a.drop_weak):
                index[text] = cid
            elif not err:
                index.pop(text, None)
                (OUT / f'{cid}.mp3').unlink(missing_ok=True)   # misread: the app's phone voice reads the kana instead
            if n % 100 == 0:
                idx_path.write_text(json.dumps(index, ensure_ascii=False), encoding='utf8')
                print(f'{n}/{len(todo)}', flush=True)
    idx_path.write_text(json.dumps(index, ensure_ascii=False), encoding='utf8')
    (OUT / ('check_accent.json' if a.accent else 'check.json')).write_text(json.dumps(weak, ensure_ascii=False, indent=1), encoding='utf8')
    print(f'done: {len(todo) - len(weak)} ok, {len(weak)} to look at (speech/check.json)')


if __name__ == '__main__':
    main()
