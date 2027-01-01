#!/usr/bin/env python3
"""Plain words for grammar terms in the explanations: "volitional" says nothing to a learner, "the “let's” form (〜よう)" does.

Run after adding or rebuilding grammar.json, exam.json or data/exam_mock.json (safe to run again). With --list it only
prints the strings that would change. The same names are used on the verb-form cards (CONJ_FORMS in index.html).
"""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
# Whole strings first (where a word-for-word swap would read badly), then the terms, longest first.
WHOLE = {
    'causative: make / let someone do': 'make / let someone do it',
    'potential: can': 'can (the verb itself changes)',
    'passive: be ~ed (by someone)': 'be ~ed (by someone); it is done to me',
    'so that; in order that (non-volitional goal)': "so that; in order that (a result you can't simply decide)",
    'Group 2 causative: 考えさせてください = let me think about it.': '考える → 考えさせて: 考えさせてください = let me think about it.',
    'Purpose ために needs a volitional verb with the same subject; otherwise use 〜ように. As cause it is formal and neutral, unlike 〜せいで (bad) or 〜おかげで (good).':
        'Purpose ために needs something you decide to do yourself; otherwise use 〜ように. As cause it is formal and neutral, unlike 〜せいで (bad) or 〜おかげで (good).',
    'Used with non-volitional verbs (potential forms, ない-forms, わかる, 見える) or when the two clauses have different subjects. Compare 〜ために, which needs a volitional verb with the same subject.':
        "Used for results you can't simply decide (can-forms, ない-forms, わかる, 見える) or when two different people are involved. Compare 〜ために, for what you decide to do yourself.",
    'Not ように (YO-YO on the knee: so that, non-volitional like 忘れない / できる) — ために is TAME: a deliberate goal, same subject.':
        "Not ように (YO-YO on the knee: so that, for what you can't decide, like 忘れない / できる). ために is TAME: a goal you decide on yourself.",
    '見える is non-volitional, so purpose is expressed with 〜ように.': "You can't decide that something is visible (見える), so the purpose takes 〜ように.",
    '間に合う is non-volitional; 〜ように marks the goal.': "You can't simply decide to be in time (間に合う); 〜ように marks the goal.",
    '分かる is non-volitional and the subject differs, so ために is wrong and ように is correct.': "You can't decide that someone else understands (分かる), so ために is wrong and ように is correct.",
    '〜ために marks a purpose with a volitional verb; 分かる is non-volitional (and a different subject), so ように is needed.': "〜ために is for something you decide to do; 分かる isn't decided (and it's someone else who understands), so ように is needed.",
    '留学する is volitional with the same subject, so purpose is 〜ために.': 'You decide to study abroad (留学する) yourself, so the purpose is 〜ために.',
    '〜ように marks a goal with non-volitional verbs; 留学する is volitional by the same subject, so ために fits.': "〜ように is for results you can't simply decide; studying abroad is your own decision, so ために fits.",
    'Non-volitional わかる + ようになる = came to be able to understand (change over time).': 'わかる + ようになる = came to be able to understand (a change over time).',
    "〜よう is volitional ('let's'); a fever can't intend anything, and the result needs past.": "〜よう means “let's / I'll”; a fever can't decide anything, and the result needs the past.",
    '下げる is transitive and よう is volitional; the result after たら should be 下がった.': "下げる takes を, and 〜よう means “let's / I'll”; the result after たら should be 下がった.",
    "The volitional form means 'let's / I'll' and expresses someone's intention; rain has no will, and it doesn't report hearsay.": "This form means “let's / I'll”, what someone wants to do; rain wants nothing, and it doesn't report hearsay.",
    'Causative-passive: my friend made me wait 30 minutes.': '“Be made to”: my friend made me wait 30 minutes.',
    '起きさせて is causative て-form; it leaves the sentence unfinished and means \'make (someone) get up\'.': "起きさせて leaves the sentence unfinished and means 'make (someone) get up'.",
    "This mixes passive and causative and isn't a correct form.": "This mixes two forms (〜られる and 〜させる) and isn't correct.",
    "〜そうになる means 'almost ~' and attaches to verb stems (乗りそうになる), not to the potential plain form.": "〜そうになる means 'almost ~' and attaches to verb stems (乗りそうになる), not to the “can” form.",
    'Causative-passive 食べさせられる: I was made to eat it by my mother (against my will), which explains いやでした.': '食べさせられる = I was made to eat it, by my mother and against my will, which explains いやでした.',
    "Causative 'made someone read' doesn't fit 'have you read…?'.": "“Made someone read” doesn't fit “have you read…?”.",
    'Causative means I made the person step on my foot, which is odd.': '踏ませる would mean I made the person step on my foot, which is odd.',
    "This is causative ('make someone work'); the speaker was the one made to work, so causative-passive is needed.": "This means “make someone work”; the speaker was the one made to work, so the “be made to” form (させられる) is needed.",
    "させる is causative ('make/let'); お戻りさせます isn't a valid honorific.": "させる means “make / let”; お戻りさせます isn't a valid honorific.",
    "やらされて is causative-passive ('be made to do'); it doesn't ask for permission.": "やらされて means “be made to do it”; it doesn't ask for permission.",
    "終わらせられて is causative-passive ('be made to end'); it doesn't express humbly closing the meeting.": "終わらせられて means “be made to end it”; it doesn't express humbly closing the meeting.",
    "帰らせました means 'made/let someone go home' (causative).": '帰らせました means “made / let someone go home”.',
    'Ichidan verbs end in ろ in the command form, not れ.': 'る-verbs end in ろ when you give an order, not れ.',
    'Causative; nobody was made to do anything.': '“Make someone do it”; nobody was made to do anything.',
}
TERMS = [
    (r'V-volitional\s*（', 'V-よう（'), (r'V-volitional \(', 'V-よう ('), (r'V-volitional', 'V-よう'), (r'V-causative て形', 'V-させて'),
    (r'Causative て-form \(V-させて\)', 'V-させて (let / make)'), (r'Causative て-form', '〜させて (let / make)'),
    (r'[Cc]ausative-passive form', '“be made to” form'), (r'causative-passive', '“be made to” form (させられる)'), (r'Causative-passive', 'The “be made to” form (させられる)'),
    (r'The volitional form', "The “let's” form (〜よう)"), (r'[Tt]he volitional', "the “let's” form (〜よう)"), (r'volitional form', "“let's” form (〜よう)"),
    (r'(?<=[:;+(] )volitional|^Volitional|(?<=\()volitional', "“let's” form (〜よう)"), (r'volitional', "“let's” form"),
    (r'the causative', 'the “make / let” form (〜させる)'), (r'^Causative', '“Make / let” form (〜させる)'), (r'causative', '“make / let” form'),
    (r'the potential form', 'the “can” form'), (r'Potential form', '“Can” form'), (r'potential forms', '“can” forms'), (r'the potential', 'the “can” form'), (r'a potential verb', 'a “can” verb'),
    (r'V-potential', 'V-can (話せる)'), (r'(?<!possible; )(?<!chance; )potential(?! energy)', '“can” form'),
    (r'the conditional', 'the “if” form'), (r'a conditional sentence', 'an “if” sentence'),
    (r'(Godan)(?= 乗る)', 'う-verb'), (r'Godan command', 'う-verb order'), (r'Ichidan command', 'る-verb order'), (r'an ichidan verb', 'a る-verb'),
    (r'[Gg]odan verbs', 'う-verbs'), (r'[Ii]chidan verbs', 'る-verbs'), (r'\bGodan\b', 'う-verbs'), (r'\bichidan\b', 'る-verbs'), (r'Group 1', 'う-verbs'), (r'Group 2', 'る-verbs'),
]
SKIP = {'id', 'img', 'gl', 'picture', 'k', 'rev'}   # names, and tap meanings ("possible; potential" is a real meaning of 可能)

def plain(t):
    if t in WHOLE: return WHOLE[t]
    n = t
    for a, b in TERMS: n = re.sub(a, b, n)
    if n == t: return t
    n = re.sub(r"(?<![Tt]he )(?<!standard )(“(?:let's|can|if|make / let|be made to)” form)\b", r'the \1', n, flags=re.I)
    n = n.replace('he “Can” form', 'he “can” form').replace('he “Make / let” form', 'he “make / let” form')
    return n[0].upper() + n[1:] if n.startswith('the ') else n

def walk(o, log, key=''):
    if isinstance(o, str):
        if key in SKIP: return o
        n = plain(o)
        if n != o: log.append((o, n))
        return n
    if isinstance(o, list): return [walk(x, log, key) for x in o]
    if isinstance(o, dict): return {k: x if k in SKIP else walk(x, log, k) for k, x in o.items()}
    return o

if __name__ == '__main__':
    for name in ('grammar.json', 'exam.json', 'data/exam_mock.json'):
        p = ROOT / name; raw = p.read_text(encoding='utf-8'); log = []
        new = walk(json.loads(raw), log)
        print(f'{name}: {len(log)} changed')
        if '--list' in sys.argv:
            for a, b in log: print('  -', a, '\n  +', b)
        elif log:
            kw = dict(indent=1) if raw.startswith('{\n "') else dict(indent=2) if raw.startswith(('{\n  ', '[\n  ')) else dict(separators=(',', ':'))
            p.write_text(json.dumps(new, ensure_ascii=False, **kw) + ('\n' if raw.endswith('\n') else ''), encoding='utf-8')
