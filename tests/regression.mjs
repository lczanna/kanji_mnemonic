// Regression tests: the learner's progress must survive every app update and every way the app can start.
// Runs the real index.html in headless Chromium with a fake Claude account (window.claude: db + user).
//
//   node tests/regression.mjs          # from the repo root; exits 1 if any test fails
//
// Run before every publish (CLAUDE.md).
import { createRequire } from 'module';
import { spawn } from 'child_process';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');   // global install works too

createRequire(import.meta.url)('./scheduler.cjs');
const ROOT = new URL('..', import.meta.url).pathname;
// SHARD=2/4 runs the 2nd quarter of the tests on its own port range, so four can run at once.
const [SHARD, SHARDS] = (process.env.SHARD || '1/1').split('/').map(Number);
const PORT = 8690 + SHARD * 100 + Math.floor(Math.random() * 100);
const URL_ = `http://localhost:${PORT}/index.html`;
const T = new Date(); const ymd = d => d.toISOString().slice(0, 10);
const daysAgo = n => ymd(new Date(Date.now() - n * 86400000));

// A learner several weeks in: kanji, words, grammar, parts, a look-alike pair; some reviewed many times.
const kanji = JSON.parse(fs.readFileSync(ROOT + 'kanji.json', 'utf8'));
const vocab = JSON.parse(fs.readFileSync(ROOT + 'vocab.json', 'utf8'));
const grammar = JSON.parse(fs.readFileSync(ROOT + 'grammar.json', 'utf8'));
const cards = {};
const pack = (s, reps, last, due) => [s, 5, reps, 0, last, due, 0];
kanji.cards.slice(0, 250).forEach((k, i) => { cards[k.kanji] = pack(10 + i % 30, 2 + i % 6, daysAgo(1 + i % 9), daysAgo(-3 - i % 20)); });
vocab.filter(v => v.p && v.p < 400).slice(0, 200).forEach((v, i) => { cards['v:' + v.w] = pack(8, 1 + i % 5, daysAgo(1 + i % 7), daysAgo(-2 - i % 15)); });
grammar.slice(0, 30).forEach((g, i) => { cards['g:' + g.id] = pack(6, 3, daysAgo(2), daysAgo(-4)); });
kanji.partCards.slice(0, 20).forEach(p => { cards['c:' + p.kanji] = pack(9, 2, daysAgo(3), daysAgo(-6)); });
cards['v:健康'] = pack(13.978, 5, daysAgo(2), daysAgo(-10));
cards['一'] = pack(34.7, 4, daysAgo(8), daysAgo(-20));
const REMOTE_N = Object.keys(cards).length;
const meta = { stats: { totalReviews: 3000, correctReviews: 2500 }, settings: {}, settingsAt: 1, history: { [daysAgo(1)]: 150 }, newByDay: {}, hookSeen: {} };

// The fake account: docs in memory, optional delay or failure, every write recorded.
function fakeClaude(opts) {
  window.__writes = [];
  const docs = opts.docs;
  const gate = opts.hold && new Promise(resolve => { window.__letSyncRun = resolve; });
  const wait = () => gate || new Promise(r => setTimeout(r, opts.delay || 0));
  const db = { doc: path => ({
    get: async () => { await wait(); if (opts.fail) throw new Error('offline'); const name = path.split('/').pop(); return { exists: !!docs[name], data: () => docs[name] }; },
    set: async body => { window.__writes.push([path.split('/').pop(), JSON.parse(JSON.stringify(body))]); },
  }) };
  window.claude = { use: async cap => cap === 'db' ? db : cap === 'user' ? { id: async () => 'u_test' } : null };
}

const server = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: ROOT, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 800));
const executablePath = process.env.CHROMIUM_PATH || ['/opt/pw-browsers/chromium', chromium.executablePath(), '/usr/bin/chromium'].find(path => fs.existsSync(path));
const browser = await chromium.launch({ executablePath });
let failed = 0;
async function page(opts = {}, local) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  p.errors = []; p.on('pageerror', e => p.errors.push(e.message));
  if (opts.cloud !== false) await p.addInitScript(fakeClaude, { docs: { meta, cards0: { cards } }, delay: opts.delay, fail: opts.fail });
  if (local) await p.addInitScript(([k, v]) => { if (!sessionStorage.__seeded) { localStorage.setItem(k, v); sessionStorage.__seeded = 1; } }, ['kanji_srs_data', JSON.stringify(local)]);
  await p.goto(URL_);
  await p.waitForFunction(() => typeof DECK !== 'undefined' && DECK.length > 0);
  return p;
}
let testNo = 0;
async function test(name, fn) {
  if (process.env.ONLY && !name.includes(process.env.ONLY)) return;   // ONLY="part of a name" runs just those
  if (testNo++ % SHARDS !== SHARD - 1) return;
  try { await fn(); console.log('ok  ', name); }
  catch (e) { failed++; console.log('FAIL', name, '\n     ', e.message.slice(0, 430)); }
  finally { await Promise.all(browser.contexts().map(c => c.close())); }
}
const eq = (a, b, what) => { if (a !== b) throw new Error(`${what}: expected ${b}, got ${a}`); };
const yes = (v, what) => { if (!v) throw new Error(what); };
const pulled = p => p.waitForFunction(() => SYNC.pulled && !SYNC.waiting, null, { timeout: 15000 });

await test('empty device loads every card from the account', async () => {
  const p = await page();
  await pulled(p);
  // Every account card is there; the only extras are own-word checks from learned kanji (linkOwnWords).
  const ld = await p.evaluate(keys => ({ missing: keys.filter(k => !appData.cards[k]).length,
    odd: Object.keys(appData.cards).filter(k => !keys.includes(k) && !(appData.cards[k].triaged && k.startsWith('v:') && (BY_WORD[k.slice(2)].ki || BY_WORD[k.slice(2)].w.length === 1))).length }), Object.keys(cards));
  eq(ld.missing, 0, 'account cards missing after loading'); eq(ld.odd, 0, 'cards added that are not own-word checks');
  eq(await p.evaluate(() => appData.cards['v:健康'].reps), 5, '健康 reviews');
  yes(!(await p.evaluate(() => newQueueOf('vocab').some(v => v.w === '健康'))), '健康 offered as new');
  yes(!(await p.evaluate(() => newQueueOf('kanji').some(k => k.kanji === '一'))), '一 offered as new');
  eq(p.errors.length, 0, 'page errors: ' + p.errors.join('; '));
});

await test('nothing is pushed until the account copy has been merged, and the push loses no card', async () => {
  const p = await page({ delay: 3000 });
  eq(await p.evaluate(() => window.__writes.length), 0, 'writes before loading');
  await pulled(p);
  await p.waitForTimeout(300);
  const pushed = await p.evaluate(() => window.__writes.filter(([n]) => n.startsWith('cards')).reduce((a, [, b]) => a + Object.keys(b.cards).length, 0));
  yes(pushed === 0 || pushed >= REMOTE_N, `push would drop cards: ${pushed} of ${REMOTE_N}`);
});

await test('studying waits while progress loads; lessons for cards you have are dropped', async () => {
  const p = await page({ delay: 2500 });
  await p.evaluate(() => runQueue([], [{ type: 'vocab', x: BY_WORD['健康'], mode: 'learn' }, { type: 'kanji', x: BY_KANJI['一'], mode: 'learn' },
    { type: 'vocab', x: VOCAB.find(v => v.p > 1500 && (v.k || []).length > 1), mode: 'learn' }], 'all'));
  yes(await p.evaluate(() => !session && !$('modal').hidden && /Loading your progress/.test($('modal-body').textContent)), 'session started before progress loaded');
  await pulled(p);
  eq(await p.evaluate(() => $('modal').hidden), true, 'loading notice closes');
  eq(await p.evaluate(() => parked ? parked.queue.length : 0), 1, 'lessons left after loading (only the unknown word)');
});

await test('a session restored at start-up waits for progress and loses its known lessons', async () => {
  const p = await page({ delay: 2000 });
  await p.evaluate(() => { localStorage.setItem('kanji_srs_session', JSON.stringify({ day: today(), parked: false, s: { queue: [{ t: 'vocab', k: 'v:健康', mode: 'learn' }, { t: 'kanji', k: '一', mode: 'learn' }], i: 0, revealed: false, done: 0, kind: 'study', type: 'all' } })); });
  await p.reload();
  await p.waitForFunction(() => typeof DECK !== 'undefined' && DECK.length > 0);
  eq(await p.evaluate(() => !!session), false, 'restored session opened before progress loaded');
  await pulled(p);
  eq(await p.evaluate(() => !!session || !!(parked && parked.queue.length)), false, 'known lessons survived loading');
});

await test('if the account cannot be reached, nothing is written and studying asks first', async () => {
  const p = await page({ fail: true });
  await p.waitForFunction(() => SYNC.failed);
  await p.evaluate(() => runQueue([], [{ type: 'vocab', x: BY_WORD['健康'], mode: 'learn' }], 'all'));
  yes(await p.evaluate(() => !session && /Couldn't load your progress/.test($('modal-body').textContent)), 'no warning before studying');
  eq(await p.evaluate(() => window.__writes.length), 0, 'writes to the account');
});

await test('merge: the copy with more reviews wins, whatever the dates', async () => {
  const p = await page({ cloud: false });
  const r = await p.evaluate(() => {
    const old = { stability: 14, difficulty: 7, reps: 5, lapses: 1, lastReview: '2026-01-02', due: '2026-02-01' };
    const relearned = { stability: 3, difficulty: 5, reps: 1, lapses: 0, lastReview: '2099-01-01', due: '2099-01-03' };
    appData.cards['v:健康'] = relearned; mergeRemote({ cards: { 'v:健康': old }, meta: null });
    const a = appData.cards['v:健康'].reps;
    appData.cards['v:健康'] = Object.assign({}, old, { reps: 6, lastReview: '2026-01-05' }); mergeRemote({ cards: { 'v:健康': old }, meta: null });
    return [a, appData.cards['v:健康'].reps];
  });
  eq(r[0], 5, 're-taught copy vs real history');
  eq(r[1], 6, 'newer review on this device');
});

await test('"Already know it" and "Got it" never overwrite a reviewed card', async () => {
  const p = await page();
  await pulled(p);
  const r = await p.evaluate(() => {
    markKnown('v:健康'); const a = appData.cards['v:健康'].reps;
    SYNC.anyway = true; runQueue([], [{ type: 'vocab', x: BY_WORD['健康'], mode: 'learn' }], 'all');
    document.getElementById('a-learned')?.click();
    return [a, appData.cards['v:健康'].reps, (session ? session.queue : []).filter(q => q.x === BY_WORD['健康'] && q.mode === 'quiz').length];
  });
  eq(r[0], 5, 'reviews after "Already know it"'); eq(r[1], 5, 'reviews after "Got it"'); eq(r[2], 0, 'extra first-quiz for a reviewed card');
});

await test('old saved data (no newer fields) loads with every card and keeps the storage keys', async () => {
  const local = { version: 2, cards: { '一': { stability: 30, difficulty: 3, reps: 4, lapses: 0, lastReview: daysAgo(5), due: daysAgo(-20) },
    'v:健康': { stability: 13, difficulty: 7, reps: 5, lapses: 1, lastReview: daysAgo(2), due: daysAgo(-9) } },
    stats: { totalReviews: 10 }, settings: {}, history: {}, newByDay: {}, triaged: {} };
  const p = await page({ cloud: false }, local);
  const r = await p.evaluate(() => [Object.keys(appData.cards).filter(k => !appData.cards[k].triaged).length, typeof appData.hookSeen, !!localStorage.getItem('kanji_srs_data'), appData.cards['v:健康'].reps, appData.cards['一'].reps]);
  eq(r[0], 2, 'cards (besides own-word checks)'); eq(r[4], 4, 'kanji reviews kept'); eq(r[1], 'object', 'missing fields filled'); eq(r[2], true, 'storage key kanji_srs_data'); eq(r[3], 5, 'reviews kept');
  eq(p.errors.length, 0, 'page errors: ' + p.errors.join('; '));
});

await test('every card key the app uses still exists in the decks (no orphaned progress)', async () => {
  const p = await page({ cloud: false });
  const missing = await p.evaluate(keys => keys.filter(k => k.startsWith('v:') ? !BY_WORD[k.slice(2)] : k.startsWith('g:') ? !BY_GID[k.slice(2)]
    : k.startsWith('c:') ? !BY_PART[k.slice(2)] : k.startsWith('p:') ? false : !BY_KANJI[k]), Object.keys(cards));
  eq(missing.length, 0, 'keys without a card: ' + missing.slice(0, 5).join(' '));
});

await test('look-alike groups with a part card (矢): shown on cards, never quizzed or turned into a lesson card', async () => {
  const p = await page({ cloud: false });
  await p.waitForFunction(() => LOOK.length > 0);
  const r = await p.evaluate(() => {
    const C = { stability: 5, difficulty: 5, reps: 3, lapses: 0, lastReview: today(), due: '2099-01-01' };
    for (const c of ['午', '牛', '天', '夫', '失', 'c:矢']) appData.cards[c] = Object.assign({}, C);
    const quizzed = new Set([...peersOf('牛'), ...peersOf('失'), ...whichItem(BY_KANJI['午']).opts, ...whichItem(BY_KANJI['失']).opts]);
    return { inGroups: groupsOf('矢').length, quizzedPart: quizzed.has('矢'), lessons: pendingLookLessons(20).every(i => i.x && BY_KANJI[i.x.kanji]),
      panel: /Don't confuse/.test(partBackHtml(BY_PART['矢'])) };
  });
  yes(r.inGroups >= 1, 'dart not in any group'); eq(r.quizzedPart, false, 'part offered as a quiz answer');
  eq(r.lessons, true, 'lesson card for a part'); eq(r.panel, true, 'part card shows its look-alikes');
  eq(p.errors.length, 0, 'page errors: ' + p.errors.join('; '));
});

await test('sorting added N4 words: Know it makes a light card, Not yet leaves it to learn, Undo restores, reviewed cards untouched', async () => {
  const p = await page({ cloud: false });
  const r = await p.evaluate(() => {
    const ws = wordsToSort(); if (ws.length < 3) return { n: ws.length };
    appData.cards['v:' + ws[2].w] = { stability: 9, difficulty: 5, reps: 4, lapses: 0, lastReview: today(), due: '2099-01-01' };
    startWordTriage();
    const a = session.queue[0].x.w, b = session.queue[1].x.w;
    triageAnswer(true); triageAnswer(false); triageUndo(); triageAnswer(false);
    return { n: ws.length, a: appData.cards['v:' + a], triA: appData.triaged['v:' + a], b: appData.cards['v:' + b] || null, triB: appData.triaged['v:' + b],
      third: appData.cards['v:' + ws[2].w].reps, inQueue: session.queue.some(q => q.x.w === ws[2].w) };
  });
  yes(r.n >= 3, 'no words to sort');
  eq(r.triA, 'known', 'first word marked'); eq(r.a.reps, 1, 'known word gets a light card'); eq(!!r.a.triaged, true, 'known card is triaged');
  eq(r.b, null, '"Not yet" makes no card'); eq(r.triB, 'unknown', 'second word marked unknown');
  eq(r.inQueue, false, 'a word you already have offered for sorting'); eq(r.third, 4, 'reviewed card kept');
  eq(p.errors.length, 0, 'page errors: ' + p.errors.join('; '));
});

await test('furigana only over kanji you haven\'t studied, in sentences and ordering parts', async () => {
  const p = await page({ cloud: false });
  const r = await p.evaluate(() => {
    for (const c of ['話', '仕', '事']) appData.cards[c] = { stability: 5, difficulty: 5, reps: 3, lapses: 0, lastReview: today(), due: '2099-01-01' };
    const o = BY_GID['ni-tsuite'].order;
    return { split: furiHtml('話し合った', 'はなしあった'), known: furiHtml('仕事', 'しごと'), chunk: rubyRuns(o.chunks[2], o.rb.chunks[2]), hasRb: GRAMMAR.filter(g => g.order).every(g => g.order.rb) };
  });
  eq(r.split, '話し<ruby>合<rt>あ</rt></ruby>った', 'reading split over the kanji'); eq(r.known, '仕事', 'studied kanji stay bare');
  yes(/<ruby>両親<rt>りょうしん<\/rt><\/ruby>/.test(r.chunk), 'ordering part without its reading: ' + r.chunk); eq(r.hasRb, true, 'ordering items without readings');
});

await test('a word a text spells in kana shows in kanji once you\'ve studied it, never a homophone', async () => {
  const p = await page({ cloud: false });
  await p.waitForFunction(() => EXAM.read.length > 0);
  const r = await p.evaluate(() => {
    const t = Object.keys(GL).find(s => s.includes('かいだんを使ってください'));
    const before = glossHtml(t, true), plain = glossHtml(t);
    appData.cards['v:階段'] = { stability: 5, difficulty: 5, reps: 2, lapses: 0, lastReview: today(), due: '2099-01-01' };
    const after = glossHtml(t, true), after2 = glossHtml(t);
    let swaps = 0, bad = [];
    for (const [s, ws] of Object.entries(GL)) for (const [st, len, , lemma, lr, m] of ws) {
      const w = s.slice(st, st + len), v = kanaWordOf(lemma, lr, m);
      if (!v) continue;
      appData.cards['v:' + v.w] = appData.cards['v:' + v.w] || { reps: 1 };
      const k = kanaToKanji(w, lemma, m, lr);
      if (k !== w) { swaps++; if (kata2hira(v.r).slice(0, 1) !== w.slice(0, 1) || k.length > w.length) bad.push(w + '→' + k); }
    }
    return { plain: after2 === plain, before: !/>かいだん<\/button>/.test(before), after: /<ruby>階段<rt>かいだん<\/rt><\/ruby>/.test(after), swaps, bad: bad.slice(0, 10) };
  });
  eq(r.before, false, 'kana until studied'); eq(r.plain, true, 'swapped outside reading passages'); eq(r.after, true, '階段 with furigana over the kanji not studied');
  yes(r.swaps > 20, 'few words swapped: ' + r.swaps); eq(r.bad.length, 0, 'odd swaps: ' + r.bad);
});

await test('a kana word whose meaning names the studied word shows in kanji (たのみ → 頼み); kana-spelled words and unclear ones stay', async () => {
  const p = await page({ cloud: false });
  const r = await p.evaluate(() => {
    for (const w of ['頼む', '為', '沢山', '厚い', '暑い', '熱い', '傘']) appData.cards['v:' + w] = { reps: 2 };
    return [kanaToKanji('たのみ', 'たのむ', 'to ask, request (頼む); (たのむよ) please', 'たのむ'),
      kanaToKanji('ため', 'ため', 'for (the sake of); in order to', 'ため'),
      kanaToKanji('たくさん', 'たくさん', 'a lot; many', 'たくさん'),
      kanaToKanji('あつい', 'あつい', 'hot (暑い weather; 熱い to the touch); thick (厚い)', 'あつい'),
      kanaToKanji('かさ', 'かさ', 'umbrella', 'かさ'),
      kanaToKanji('とれる', 'とれる', '(photo) to come out (撮れる)', 'とれる')];
  });
  eq(r.join(' '), '頼み ため たくさん あつい 傘 とれる', 'swaps');
});

await test('exam conditions: no tap meanings until answered, long texts come up early, the setting survives old data', async () => {
  const p = await page({ cloud: false });
  await p.waitForFunction(() => EXAM.read.length > 0);
  const r = await p.evaluate(() => {
    const x = EXAM.read.find(r => r.kind === 'long');
    const it = { type: 'exam', x, mode: 'exam', answers: [] };
    session = { kind: 'study', queue: [it], i: 0, revealed: false };
    const open = examScreen(it, []).inner.front;
    appData.settings.examMode = true;
    const strict = examScreen(it, []).inner.front;
    session.revealed = true;
    const after = examScreen(it, []).inner.front;
    appData.settings.examMode = false; session = null;
    return { longs: EXAM.read.filter(r => r.kind === 'long').length, open: /class="gl"/.test(open), strict: /class="gl"/.test(strict),
      after: /class="gl"/.test(after), firstKinds: readOrder(EXAM.read).slice(0, 4).every(r => readLen(r) < 180), def: emptyData().settings.examMode };
  });
  yes(r.longs >= 8, 'long texts: ' + r.longs); eq(r.open, true, 'taps normally'); eq(r.strict, false, 'no taps under exam conditions');
  eq(r.after, true, 'taps after answering'); eq(r.firstKinds, true, 'a beginner starts on the short ones'); eq(r.def, false, 'off by default');
});

await test('underlined phrases ①②③ in reading texts: underlined with and without tap meanings, the number itself not', async () => {
  const p = await page({ cloud: false });
  await p.waitForFunction(() => EXAM.read.length > 0);
  const r = await p.evaluate(() => {
    const x = EXAM.read.find(r => r.under && r.under.length === 3);
    const d = document.createElement('div');
    d.innerHTML = passageHtml(x.text, x.under);
    const tapped = [...d.querySelectorAll('.ul')].map(e => e.textContent).join('');
    d.innerHTML = x.text.split('\n').map(l => underHtml(l, underRanges(l, x.under))).join('');
    const plain = [...d.querySelectorAll('.ul')].map(e => e.textContent).join('');
    const want = x.under.join('');
    return { tapped: tapped.replace(/[\u3040-\u309f]*(?=)/g, '') && tapped.includes(x.under[0].slice(-2)), plainOk: plain === want, circled: /[①②③]/.test(tapped + plain), first: EXAM.read.filter(r => r.kind === 'medium').length && hardFirst(EXAM.read).find(r => r.kind === 'medium').hard };
  });
  yes(r.tapped, 'underlined with tap meanings'); yes(r.plainOk, 'underlined without tap meanings');
  eq(r.circled, false, 'the circled number is not underlined'); eq(r.first, true, 'the exam-style texts come first');
});

await test('"I mix these up" on a look-alike makes a pair card and leaves both kanji cards untouched', async () => {
  const p = await page({ cloud: false });
  await p.waitForFunction(() => LOOK.length && groupsOf('以').length);
  const r = await p.evaluate(() => {
    for (const c of ['以', '代']) appData.cards[c] = { stability: 9, difficulty: 5, reps: 4, lapses: 0, lastReview: today(), due: '2099-01-01' };
    const before = JSON.stringify([appData.cards['以'], appData.cards['代']]);
    document.body.insertAdjacentHTML('beforeend', `<div id="t-lk">${lookPanelHtml(BY_KANJI['以'])}</div>`);
    const b = document.querySelector('#t-lk [data-mix="代|以"]');
    if (b) b.click();
    return { btn: !!b, card: !!appData.cards['p:代|以'], same: JSON.stringify([appData.cards['以'], appData.cards['代']]) === before, again: !document.querySelector('#t-lk [data-mix="代|以"]') };
  });
  eq(r.btn, true, 'button shown'); eq(r.card, true, 'pair card made'); eq(r.same, true, 'kanji cards changed'); eq(r.again, true, 'button still there');
});

await test('reading traps keep the kana you can see (代わり: only the 代 part changes)', async () => {
  const p = await page({ cloud: false });
  const r = await p.evaluate(() => {
    const mixed = VOCAB.filter(v => vform(v) === 'kanji' && /[ぁ-ん]/.test(v.w) && /[一-鿿]/.test(v.w));
    let withQ = 0; const bad = [];
    for (const v of mixed) {
      const t = readingTraps(v.r, v.w); if (!t) continue; withQ++;
      const tail = v.w.match(/[ぁ-ん]+$/), head = v.w.match(/^[ぁ-ん]+/);
      for (const x of t) if ((tail && !x.endsWith(tail[0])) || (head && !x.startsWith(head[0]))) bad.push(v.w + ':' + x);
    }
    return { n: mixed.length, withQ, bad: bad.slice(0, 8), kawari: readingTraps('かわり', '代わり') };
  });
  eq(r.bad.length, 0, 'traps change visible kana: ' + r.bad); yes(r.withQ > r.n * 0.7, `only ${r.withQ}/${r.n} words get the question`);
  yes(r.kawari && r.kawari.every(x => x.endsWith('わり')), '代わり traps: ' + r.kawari);
});

await test('a backlog fits the day\'s minutes: most-forgotten reviews first, the rest wait untouched, no new cards', async () => {
  const p = await page({ cloud: false });
  const r = await p.evaluate(() => {
    const t = today(), ago = n => addDays(t, -n);
    DECK.slice(0, 300).forEach((k, i) => { appData.cards[k.kanji] = { stability: 2 + i % 40, difficulty: 5, reps: 3, lapses: 0, lastReview: ago(5 + i % 10), due: ago(1 + i % 3) }; });
    Object.assign(appData.settings, { budgetWeekday: '30', budgetWeekend: '30' }); appData.planDay = null; appData.studySec = {}; planCache = null;
    const before = JSON.stringify(appData.cards);
    const p = planToday(), rev = appData.planDay.rev, cap = Math.max(20, Math.floor((30 - p.practiceMin) * 60 / p.t.review));
    const shown = dueToday('kanji').length, allDue = dueOf('kanji').length;
    const untouched = JSON.stringify(appData.cards) === before;
    const worstIn = Math.max(...rev.map(k => recall(appData.cards[k]))), bestOut = Math.min(...dueOf('kanji').map(x => x.kanji).filter(k => !rev.includes(k)).map(k => recall(appData.cards[k])));
    // An old day plan (no review list) from earlier today is refitted, minus the minutes already studied.
    appData.planDay = { date: t, due: 300, t: timing() }; appData.studySec = { [t]: 600 }; planCache = null; planToday();
    const refit = appData.planDay.rev.length;
    // A light day: everything due fits, nothing waits, and new cards come back.
    for (const k of DECK.slice(20, 300)) delete appData.cards[k.kanji];
    appData.planDay = null; appData.studySec = {}; planCache = null; const light = planToday();
    return { cap, revN: rev.length, shown, allDue, untouched, firstOk: worstIn <= bestOut,
      newToday: TYPES.reduce((a, ty) => a + p.limit[ty], 0), refit, lightRev: appData.planDay.rev, lightNew: TYPES.reduce((a, ty) => a + light.limit[ty], 0) };
  });
  eq(r.revN, r.cap, 'reviews fitted to the budget'); eq(r.shown, r.cap, 'today shows only the fitted reviews'); yes(r.allDue > r.cap, 'backlog stays due');
  eq(r.firstOk, true, 'most-forgotten first'); eq(r.untouched, true, 'waiting cards changed'); eq(r.newToday, 0, 'new cards while the backlog fills the day');
  yes(r.refit < r.cap, `old plan refitted minus minutes studied: ${r.refit} vs ${r.cap}`); eq(r.lightRev, null, 'light day: nothing waits'); yes(r.lightNew > 0, 'light day: new cards');
});

await test('a full study session runs: every screen opens and 80 cards of all kinds answer without an error', async () => {
  const p = await page();
  await p.waitForFunction(() => SYNC.pulled && LOOK.length && Object.keys(EXAMPLES).length);
  const r = await p.evaluate(() => {
    for (const v of ['today', 'deck', 'stats', 'more', 'today', 'planner']) { view = v; render(); }
    document.getElementById('go-all').click();
    const kinds = new Set();
    for (let i = 0; i < 80; i++) {
      const it = session && session.queue[session.i];
      if (!it) break;
      kinds.add(it.type + ':' + (it.task || it.mode));
      let el = null;
      for (const q of ['#a-reveal', '#a-hook', '#a-continue', '.ans.good', '.ans.next', '#r-more', '.ans', 'button']) { el = document.querySelector('#answer-bar ' + q); if (el) break; }
      if (!el || el.disabled) el = document.querySelector('#sheet .opts button:not([disabled])') || el;
      if (!el) return { stuck: [...kinds] };
      el.click();
    }
    return { kinds: [...kinds] };
  });
  eq(p.errors.length, 0, 'errors: ' + p.errors); eq(r.stuck, undefined, 'session stuck after ' + r.stuck); yes(r.kinds.length >= 5, 'kinds: ' + r.kinds);
});

await test('a reading quiz never offers another real reading of the word as wrong (空: そら and から)', async () => {
  const p = await page({ cloud: false });
  const r = await p.evaluate(() => {
    const bad = [];
    for (let k = 0; k < 3; k++) for (const v of VOCAB) {   // traps are random: three rounds
      const t = readingTraps(v.r, v.w);
      for (const x of t || []) if ((v.ar || []).includes(x)) bad.push(v.w + ':' + x);
    }
    return { bad: [...new Set(bad)].slice(0, 10), sora: BY_WORD['空'].ar };
  });
  eq(r.bad.length, 0, 'real readings offered as wrong: ' + r.bad); yes((r.sora || []).includes('そら'), '空 lists そら');
});

await test('a removed duplicate word (いくら next to 幾ら) moves its progress to the word that stays, from load and from the account', async () => {
  const local = { version: 3, cards: { 'v:お皿': { stability: 10, difficulty: 3, reps: 1, lapses: 0, lastReview: daysAgo(1), due: daysAgo(-3), triaged: true },
      'v:いくら': { stability: 10, difficulty: 3, reps: 1, lapses: 0, lastReview: daysAgo(1), due: daysAgo(-5), triaged: true },
      'v:幾ら': { stability: 6, difficulty: 5, reps: 2, lapses: 0, lastReview: daysAgo(2), due: daysAgo(-4) } },
    stats: {}, settings: {}, history: {}, newByDay: {}, triaged: { 'v:お皿': 'known' } };
  const p = await page({ cloud: false }, local);
  const r = await p.evaluate(() => {
    const a = { plate: !!appData.cards['v:皿'], plateOld: !!appData.cards['v:お皿'], ikura: appData.cards['v:幾ら'].reps, kana: !!appData.cards['v:いくら'], tri: appData.triaged['v:皿'] };
    mergeRemote({ cards: { 'v:お弁当': { stability: 10, difficulty: 3, reps: 1, lastReview: today(), due: today(), triaged: true } }, meta: null }); moveKeys(appData);
    return Object.assign(a, { bento: !!appData.cards['v:弁当'], bentoOld: !!appData.cards['v:お弁当'], gone: ['いただく', 'いくら', 'お皿', 'お菓子', 'お弁当'].filter(w => BY_WORD[w]) });
  });
  eq(r.plate, true, 'お皿 progress on 皿'); eq(r.plateOld, false, 'old key left'); eq(r.ikura, 2, '幾ら keeps its own card'); eq(r.kana, false, 'いくら key left');
  eq(r.tri, 'known', 'sort answer moved'); eq(r.bento, true, 'pulled お弁当 moved to 弁当'); eq(r.bentoOld, false, 'pulled old key left'); eq(r.gone.length, 0, 'duplicates still in the deck: ' + r.gone);
});

await test('new cards can run until the day before the exam (no fixed review-only week)', async () => {
  const p = await page({ cloud: false }, null);
  const r = await p.evaluate(() => {
    appData.settings.examDate = addDays(today(), 5); appData.settings.bufferDays = 1; planCache = null;
    const a = { final: finalWeek(), finish: finishNewBy() };
    appData.settings.examDate = addDays(today(), 1); planCache = null;
    return Object.assign(a, { lastDay: finalWeek() });
  });
  eq(r.final, false, '5 days out with new cards until the day before: still learning');
  eq(r.lastDay, true, 'the day before the exam is review-only');
});

await test('a learned kanji gives its own word a card (a check, not a lesson from zero), unless marked "Not yet"; nothing else changes', async () => {
  const c = (reps, extra) => Object.assign({ stability: 9, difficulty: 5, reps, lapses: 0, lastReview: daysAgo(3), due: daysAgo(-4) }, extra);
  const local = { version: 3, cards: { '赤': c(3), '続': c(2), '青': c(1), 'v:選ぶ': c(4), '選': c(5) },
    stats: {}, settings: {}, history: {}, newByDay: {}, triaged: { 'v:赤': 'unknown' } };
  const p = await page({ cloud: false }, local);
  const r = await p.evaluate(() => ({ red: appData.cards['v:赤'], cont: appData.cards['v:続く'], blue: !!appData.cards['v:青'],
    choose: appData.cards['v:選ぶ'].reps, kanji: appData.cards['赤'].reps, sort: wordsToSort().some(v => v.w === '赤') }));
  eq(r.red, undefined, '赤 (sorted Not yet) still needs its lesson');
  eq(!!(r.cont && r.cont.triaged), true, '続く gets one from 続');
  eq(r.blue, false, '青 waits: its kanji has only 1 review');
  eq(r.choose, 4, 'a word card that exists is untouched'); eq(r.kanji, 3, 'the kanji card is untouched'); eq(r.sort, false, '赤 leaves the sort');
});

await test('a review is never pulled ahead of the exam, and cards the old rule piled into the Dec 2026 exam week go back to their own date', async () => {
  const E = ymd(new Date(Date.now() + 14 * 86400000));
  const local = { version: 3, cards: {}, stats: {}, settings: { examDate: E, bufferDays: 1 }, settingsAt: 1, history: {}, newByDay: {}, triaged: {} };
  const p = await page({ cloud: false }, local);
  const r = await p.evaluate(E => { appData.cards['一'] = { stability: 40, difficulty: 5, reps: 4, lapses: 0, lastReview: today(), due: today() };
    schedule('一', 3); return { due: appData.cards['一'].due, after: appData.cards['一'].due > addDays(E, -1) }; }, E);
  eq(r.after, true, 'a strong card keeps its own gap past the exam: ' + r.due);
  // A card the old rule moved into Nov 29 – Dec 5, 2026 (strong, its own date in January) and one truly overdue.
  const cards = {
    '一': { stability: 40, difficulty: 5, reps: 5, lapses: 0, lastReview: '2026-11-20', due: '2026-12-02' },
    '二': { stability: 2, difficulty: 5, reps: 3, lapses: 0, lastReview: '2026-11-20', due: '2026-12-01' },
    '三': { stability: 40, difficulty: 5, reps: 5, lapses: 0, lastReview: '2026-11-20', due: '2026-12-02' },
  };
  const a = await page({ cloud: false }, { version: 3, cards: JSON.parse(JSON.stringify(cards)), stats: {}, settings: { examDate: '2027-07-04' }, settingsAt: 1, history: {}, newByDay: {}, triaged: {} });
  const ra = await a.evaluate(() => ({ one: appData.cards['一'].due, two: appData.cards['二'].due, reps: appData.cards['一'].reps, again: unpileExamWeek(appData) }));
  yes(ra.one > '2026-12-20', 'the strong card goes back to its own date: ' + ra.one);
  eq(ra.two, '2026-12-01', 'a card whose own date has passed stays due');
  eq(ra.reps, 5, 'reviews untouched'); eq(ra.again, 0, 'running it again changes nothing');
});

await test('"Finish new cards by" brings the plan forward without the review-only stretch', async () => {
  const E = ymd(new Date(Date.now() + 200 * 86400000)), by = ymd(new Date(Date.now() + 60 * 86400000));
  const p = await page({ cloud: false }, { version: 3, cards: {}, stats: {}, settings: { examDate: E, bufferDays: 14, newBy: by, budgetWeekday: '45', budgetWeekend: '75' }, settingsAt: 1, history: {}, newByDay: {}, triaged: {} });
  const r = await p.evaluate(() => ({ fin: finishNewBy(), final: finalWeek(), W: weightedDaysLeft() }));
  eq(r.fin, by, 'new cards finish by the set date'); eq(r.final, false, 'not review-only'); yes(r.W < 80, 'the plan spreads over ~60 days: ' + r.W);
});

await test('conjugation drill: every form of each verb class, and its counts sync (the device with more answers wins)', async () => {
  const p = await page({ cloud: false }, { version: 3, cards: {}, stats: {}, settings: {}, history: {}, newByDay: {}, triaged: {} });
  const r = await p.evaluate(() => { const f = (w, k) => conjugate(BY_WORD[w])[k][0];
    return [f('書く', 'pass'), f('書く', 'cp'), f('話す', 'cp'), f('行く', 'te'), f('待つ', 'ta'), f('読む', 'vol'), f('泳ぐ', 'te'), f('買う', 'nai'),
      f('食べる', 'pot'), f('食べる', 'imp'), f('来る', 'nai'), conjugate(BY_WORD['来る']).nai[1], f('来る', 'ba'), conjugate(BY_WORD['来る']).ba[1], f('する', 'pot'), f('くださる', 'imp'), f('くださる', 'nai')].join(' '); });
  eq(r, '書かれる 書かされる 話させられる 行って 待った 読もう 泳いで 買わない 食べられる 食べろ 来ない こない 来れば くれば できる ください くださらない', 'forms');
  const q = await p.evaluate(() => { const it = conjItem(BY_WORD['食べる'], 'pass', 'name'); const m = conjItem(BY_WORD['書く'], 'cp', 'make');
    return { ambiguous: it, opts: new Set(m.x.opts).size, right: m.x.opts[m.x.answer] }; });
  eq(q.ambiguous, null, '食べられる is never asked as "which form" (passive and potential look the same)');
  eq(q.opts, 4, 'four different options'); eq(q.right, '書かされる', 'the right one');
  const c = await page({ cloud: false }, { version: 3, cards: {}, stats: {}, settings: {}, history: {}, newByDay: {}, triaged: {}, conj: { pass: { n: 3, ok: 3 }, caus: { n: 2, ok: 1 } } });
  const m = await c.evaluate(() => { mergeRemote({ cards: {}, meta: { conj: { pass: { n: 9, ok: 5 } }, conjDay: { d: today(), n: 4 } } }); return appData.conj; });
  eq(m.pass.n, 9, 'more answers win'); eq(m.caus.n, 2, 'a form only this device has stays');
});

await test('conjugation names and grammar words show hiragana until answered right 3 times', async () => {
  const p = await page({ cloud: false }, { version: 3, cards: {}, stats: {}, settings: {}, history: {}, newByDay: {}, triaged: {}, conj: { pass: { n: 4, ok: 3 }, caus: { n: 5, ok: 2 }, 't:動詞': { n: 3, ok: 3 } } });
  const r = await p.evaluate(() => [formName('pass'), formName('caus'), termHtml('動詞', 'どうし', 't:動詞'), termHtml('他動詞', 'たどうし', 't:他動詞'), formName('masu')]);
  eq(r[0], '受身形', 'passive learned: bare'); yes(r[1].includes('<rt>しえきけい</rt>'), 'causative still learning: ' + r[1]);
  eq(r[2], '動詞', 'learned word bare'); yes(r[3].includes('<rt>たどうし</rt>'), 'new word with hiragana');
  yes(r[4].startsWith('ます<ruby>形<rt>けい</rt>'), 'kana stays, only the kanji gets hiragana: ' + r[4]);
  const q = await p.evaluate(() => { const it = termItem(TERM_BY['尊敬語']); return { n: new Set(it.x.opts).size, right: it.x.opts[it.x.answer] }; });
  eq(q.n, 4, 'four options'); eq(q.right, '尊敬語', 'right answer');
});

await test('"which form fits" sentences: each has one blank and four different forms of its verb, the right one among them', async () => {
  const p = await page({ cloud: false }, { version: 3, cards: {}, stats: {}, settings: {}, history: {}, newByDay: {}, triaged: {} });
  const bad = await p.evaluate(() => CONJ_USE.filter(u => { const it = useItem(u); return !it || it.x.opts.length !== 4 || it.x.opts[it.x.answer] !== conjugate(BY_WORD[u[1]])[u[2]][0] || (u[3].match(/（　）/g) || []).length !== 1 || !CONJ_CARD[u[2]]; }).map(u => u[0]));
  eq(bad.join(','), '', 'broken sentences');
});

await test('verb forms: each new form is taught before it is asked, in plain words; the verb always has hiragana and its card one tap away', async () => {
  const cards = {}; for (const w of ['書く', '結ぶ', '食べる', '行く', '読む', '走る', '話す', '待つ', '泳ぐ', '急ぐ']) cards['v:' + w] = { stability: 10, difficulty: 3, reps: 4, lapses: 0, lastReview: daysAgo(2), due: daysAgo(-9) };
  cards['結'] = { stability: 40, difficulty: 3, reps: 9, lapses: 0, lastReview: daysAgo(1), due: daysAgo(-30) };
  const p = await page({ cloud: false }, { version: 3, cards, stats: {}, settings: {}, history: {}, newByDay: {}, triaged: {} });
  const r = await p.evaluate(() => {
    const seen = [], early = [];
    for (let i = 0; i < 40; i++) for (const it of conjItems(i % 5 ? 2 : 1)) {
      const f = it.x.f; if (!f) continue;
      if (it.teach) { seen.push(f); appData.conj['i:' + f] = { n: 1, ok: 1 }; } else if (CONJ_NEW.includes(f) && !seen.includes(f)) early.push(f);
    }
    appData.conj = {};
    const long = conjItems(20), jargon = JSON.stringify([CONJ_USE, Object.values(CONJ_FORMS).map(f => f.en), CONJ_CARD, GRAMMAR.map(g => [g.meaning, g.formation, g.note, g.mn, g.fill])]).match(/volitional|causative|godan|ichidan/gi);
    return { seen: seen.join(), early: early.join(), n: long.length, taught: long.filter(x => x.teach === 'form').length, jargon, terms: GRAM_TERMS.filter(t => !TERM_WHY[t[0]]).length,
      cards: CONJ_NEW.filter(f => !CONJ_CARD[f] || !BY_GID[CONJ_CARD[f].g]?.img || CONJ_CARD[f].uses.length !== 3).join(), term: termItem(TERM_BY['尊敬語']).teach, crowd: noWill({ m: 'to be crowded' }) };
  });
  eq(r.seen, 'imp,vol,pot,tara,ba,pass,caus,cp', 'each form is taught once, in order'); eq(r.early, '', 'asked before it was taught');
  eq(r.n, 20, 'the long drill keeps 20 questions'); eq(r.taught, 3, 'three new forms in it at most'); eq(r.jargon, null, 'textbook words in the explanations');
  eq(r.cards, '', 'forms without a card, picture or three uses'); eq(r.terms, 0, 'grammar words not explained'); eq(r.term, 'term', 'a new grammar word is shown first'); eq(r.crowd, true, 'no "let\'s be crowded"');
  const q = await p.evaluate(() => { appData.conj = {}; session = { queue: [Object.assign(conjItem(BY_WORD['結ぶ'], 'imp', 'make'), { teach: 'form' })], i: 0, revealed: false, done: 0, kind: 'study', type: 'all', path: true, leg: 1 }; openSheet();
    const txt = () => $('sheet').innerText, a = { card: txt().includes('止') && !$('sheet').querySelector('[data-copt]') };
    $('conj-got').click(); const box = $('sheet').querySelector('.word-front');
    Object.assign(a, { ask: txt().includes('Tie!'), ruby: [...$('sheet').querySelectorAll('.word-front rt, [data-copt] rt')].map(x => x.textContent).join(), line: box.children.length, size: parseFloat(getComputedStyle(box.firstElementChild).fontSize), met: appData.conj['i:imp'].n });
    $('conj-forgot').click(); const m = $('modal');
    Object.assign(a, { open: !m.hidden && !!m.querySelector('img[data-kanji="結"]') && m.innerText.includes('むす'), due: appData.cards['v:結ぶ'].due, reps: appData.cards['v:結ぶ'].reps, lapses: appData.cards['v:結ぶ'].lapses, forgot: appData.quest.forgot['v:結ぶ'] });
    $('modal-close').click(); a.still = !session.revealed && !!$('sheet').querySelector('[data-copt]');
    $('sheet').querySelector(`[data-copt="${session.queue[0].x.answer}"]`).click(); a.after = $('sheet').querySelectorAll('.rail-card img').length + ',' + $('sheet').querySelectorAll('.opt').length; $('conj-form').click(); a.form = $('modal').innerText.includes('止') && $('modal').querySelectorAll('.form-uses > div').length === 3; $('modal-close').click(); return a; });
  eq(q.card, true, 'the card comes first, with no question'); eq(q.ask, true, 'asked as what you want to say'); eq(q.ruby, 'むす,むす,むす,むす,むす', 'hiragana on the verb and every choice, even for a kanji you know'); eq(q.line, 1, 'the verb stays on one line'); yes(q.size >= 40, 'and large: ' + q.size);
  eq(q.met, 1, 'the form counts as taught'); eq(q.open, true, 'the kanji card with its picture'); eq(q.due, daysAgo(-1), 'the forgotten word comes back tomorrow'); eq([q.reps, q.lapses].join(), '4,0', 'nothing else about it changes'); eq(q.forgot, daysAgo(0), 'remembered as forgotten');
  eq(q.still, true, 'back to the same question'); eq(q.after, '0,4', 'a right answer on a form just taught: no picture'); eq(q.form, true, 'the whole form card is one tap away');
});

await test('a forgotten word opens the next day\'s session, and hiragana returns over a kanji long past its review', async () => {
  const cards = {}; vocab.filter(v => v.p && v.p < 400).slice(0, 80).forEach((v, i) => { cards['v:' + v.w] = { stability: 8, difficulty: 5, reps: 5, lapses: 0, lastReview: daysAgo(12), due: daysAgo(2) }; });
  cards['v:結ぶ'] = { stability: 10, difficulty: 3, reps: 5, lapses: 0, lastReview: daysAgo(20), due: daysAgo(0) };
  cards['結'] = { stability: 11, difficulty: 8, reps: 5, lapses: 2, lastReview: daysAgo(20), due: daysAgo(11) }; cards['命'] = { stability: 11, difficulty: 8, reps: 5, lapses: 2, lastReview: daysAgo(2), due: daysAgo(-9) };
  const p = await page({ cloud: false }, { version: 3, cards, stats: {}, settings: {}, history: {}, newByDay: {}, triaged: {}, quest: { forgot: { 'v:結ぶ': daysAgo(1), 'v:古い': daysAgo(40) } } });
  const r = await p.evaluate(() => { const q = Quest.build(RailPath.duePool()), rec = q.filter(x => x.mode === 'quiz' && ['vocab', 'kanji', 'grammar'].includes(x.type) && !x.gate);
    return { first: rec[0].x.w, gap: !!rec[0].gap, kept: Object.keys(Quest.merge(appData.quest, { forgot: { 'v:書く': today() } }).forgot).sort().join(), old: furiHtml('結ぶ', 'むすぶ').includes('<rt>'), fresh: furiHtml('命', 'いのち').includes('<rt>') }; });
  eq(r.first, '結ぶ', 'asked first'); eq(r.gap, false, 'as the plain word'); eq(r.kept, 'v:書く,v:結ぶ', 'synced; old ones dropped'); eq(r.old, true, '11 days overdue: hiragana back'); eq(r.fresh, false, 'seen two days ago: bare');
});

await test('N4 grammar: sorted like words (Know it makes a check card, Not yet waits as a new card) and taught before new N3 grammar', async () => {
  const p = await page({ cloud: false }, { version: 3, cards: { 'g:youni-purpose': { stability: 9, difficulty: 5, reps: 3, lapses: 0, lastReview: daysAgo(2), due: daysAgo(-5) } }, stats: {}, settings: {}, history: {}, newByDay: {}, triaged: {} });
  const r = await p.evaluate(() => { const n = grammarToSort().length; startGrammarTriage(); triageAnswer(true); triageAnswer(false);
    return { n, known: appData.cards['g:te-shimau'], notYet: appData.cards['g:te-oku'], tri: appData.triaged['g:te-oku'], first: newQueueOf('grammar', 2).map(g => g.id), kept: appData.cards['g:youni-purpose'].reps,
      allFill: GRAMMAR.filter(g => g.jl === 'n4').every(g => g.fill.length === 3 && g.order && g.gl && g.order.rb) }; });
  yes(r.n >= 40, 'N4 points to sort: ' + r.n);
  eq(!!(r.known && r.known.triaged), true, 'Know it: a check card'); eq(r.notYet, undefined, 'Not yet: no card yet'); eq(r.tri, 'unknown', 'recorded as not yet');
  eq(r.first[0], 'te-oku', 'N4 comes first among new grammar'); eq(r.kept, 3, 'existing grammar progress untouched'); eq(r.allFill, true, 'every N4 point has questions, glosses and readings');
});

await test('furigana over kanji that are still shaky, not over ones you know well', async () => {
  const cards = { '書': { stability: 30, difficulty: 5, reps: 6, lapses: 0, lastReview: daysAgo(3), due: daysAgo(-20) },
    '話': { stability: 1.5, difficulty: 7, reps: 2, lapses: 1, lastReview: daysAgo(1), due: daysAgo(0) },
    '読': { stability: 5, difficulty: 8, reps: 9, lapses: 4, lastReview: daysAgo(1), due: daysAgo(0) } };
  const p = await page({ cloud: false }, { version: 3, cards, stats: {}, settings: {}, history: {}, newByDay: {}, triaged: {} });
  const r = await p.evaluate(() => [furiHtml('書く', 'かく'), furiHtml('話す', 'はなす'), furiHtml('読む', 'よむ'), furiHtml('泳ぐ', 'およぐ')].map(h => h.includes('<rt>')));
  eq(r.join(), 'false,true,true,true', 'known bare; learning, often-missed and unstudied get furigana');
});

await test('the day streak counts every day in your history, not a counter that a stale device reset', async () => {
  const history = {}; for (let i = 0; i < 43; i++) history[daysAgo(i)] = 5 + i;
  const local = { version: 3, cards: {}, stats: { totalReviews: 500, correctReviews: 400, streak: 30, lastReviewDate: daysAgo(0) }, settings: {}, history, newByDay: {}, triaged: {} };
  const p = await page({ cloud: false }, local);
  eq(await p.evaluate(() => streakDays()), 43, 'streak');
  eq(await p.evaluate(() => { delete appData.history[today()]; return streakDays(); }), 42, 'today not started yet: the streak still stands');
});

await test('after the exam, study carries on toward the next JLPT session (first Sunday of July or December)', async () => {
  const local = { version: 3, cards: {}, stats: {}, settings: { examDate: daysAgo(1), bufferDays: 0 }, settingsAt: 1, history: {}, newByDay: {}, triaged: {} };
  const p = await page({ cloud: false }, local);
  const r = await p.evaluate(() => ({ E: appData.settings.examDate, sunday: new Date(appData.settings.examDate + 'T12:00:00Z').getUTCDay(),
    month: +appData.settings.examDate.slice(5, 7), final: finalWeek(), ret: retention(), newOk: newLeftToday('kanji') > 0, days: daysToExam() }));
  yes(r.E > daysAgo(0), 'exam date moved to the future: ' + r.E);
  eq(r.sunday, 0, 'a Sunday'); yes(r.month === 7 || r.month === 12, 'July or December');
  eq(r.final, false, 'not stuck in review-only'); if (r.days > 1) eq(r.newOk, true, 'new cards again');   // (the day before a session, the plan has none left to spread)
});

await test('a respelled word (貼る → 張る) keeps its progress, and a story with two kun hooks shares each with its word', async () => {
  const local = { version: 3, cards: { 'v:貼る': { stability: 8, difficulty: 4, reps: 3, lapses: 1, lastReview: daysAgo(2), due: daysAgo(-6) },
      'v:押える': { stability: 5, difficulty: 5, reps: 2, lapses: 0, lastReview: daysAgo(1), due: daysAgo(-3) } },
    stats: {}, settings: {}, history: {}, newByDay: {}, triaged: {} };
  const p = await page({ cloud: false }, local);
  const r = await p.evaluate(() => ({ reps: (appData.cards['v:張る'] || {}).reps, old: !!appData.cards['v:貼る'], word: !!BY_WORD['張る'] && !BY_WORD['貼る'],
    osa: (appData.cards['v:抑える'] || {}).reps, osaOld: !!appData.cards['v:押える'] || !!BY_WORD['押える'] }));
  eq(r.reps, 3, '貼る progress on 張る'); eq(r.old, false, 'old key left'); eq(r.word, true, 'the deck spells it 張る'); eq(r.osa, 2, '押える progress on 抑える'); eq(r.osaOld, false, '押える gone');
  const by = Object.fromEntries(vocab.map(v => [v.w, v]));
  eq([by['着る'].ki, by['着く'].ki, by['張る'].ki].join(''), '着着張', '着る, 着く and 張る share their kanji\'s story');
  eq(/Kilt/.test(by['着る'].mn) && /Two-cookie/.test(by['着く'].mn) && /Harness/.test(by['張る'].mn), true, 'each word gets its own reading\'s hook');
  eq(!by['赤ちゃん'].ki && !by['基づく'].ki, true, 'words that only start with a kun reading keep their own hook');
});

await test('every kun reading in a story (green word) is in that kanji\'s word list', async () => {
  const miss = kanji.cards.filter(c => /\^/.test(c.story || '')).filter(c => {
    const r = ((c.story.match(/\(([\u3041-\u3096]+)\)/g) || []).pop() || '').slice(1, -1);
    return !(c.vocab || []).some(v => v.r.startsWith(r));   // the story may give the stem (なな for 七つ)
  }).map(c => c.kanji);
  eq(miss.join(''), '', 'kanji whose kun word is not listed');
});

await test('one character, one picture, one story: a word read as its kanji\'s story teaches shows that story, and every other word names each kanji it is made of', async () => {
  const p = await page({ cloud: false }, null);
  const r = await p.evaluate(() => { const hira = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60)), out = {};
    // 正, 性: the same character as its kanji card, read the same way
    out.own = VOCAB.filter(v => BY_KANJI[v.w] && (BY_KANJI[v.w].sound || []).some(s => hira(s.r) === v.r) && !v.ki && !v.kp).map(v => v.w).join(' ');
    out.shown = VOCAB.filter(v => v.kp).filter(v => { const k = BY_KANJI[v.kp], h = RailPath.hookFor({ type: 'vocab', x: v }); return !h.includes(`data-kanji="${v.kp}"`) || (h.match(/<img/g) || []).length !== 1 || !h.includes(storyHtml(k.story)) || h.includes('undefined'); }).map(v => v.w).slice(0, 8).join(' ');
    out.loose = VOCAB.filter(v => v.mn && !v.ki && !v.kp).filter(v => hookHtml(v.mn, v.w).left.length).map(v => v.w + hookHtml(v.mn, v.w).left.join('')).join(' ');
    out.n = VOCAB.filter(v => v.kp).length; out.sei = wordHook(BY_WORD['性']).replace(/<[^>]+>/g, '');
    // knowing 動 is not knowing 動かす: sharing a picture never makes a card
    appData.cards['動'] = { stability: 90, difficulty: 3, reps: 9, lapses: 0, lastReview: addDays(today(), -3), due: addDays(today(), 60) }; linkOwnWords(appData); out.made = !!appData.cards['v:動かす']; return out; });
  eq(r.own, '', 'the same character with a second story'); eq(r.shown, '', 'not shown with its kanji\'s one picture and whole story'); eq(r.loose, '', 'kanji a story does not name'); yes(r.n > 300, 'words sharing: ' + r.n);
  yes(/state of mind/.test(r.sei) && /life/.test(r.sei) && /nature/.test(r.sei), r.sei); yes(!r.made, 'no card is made'); eq(p.errors.join(), '', 'browser errors');
});

await test('a kanji\'s kun word card shares that kanji\'s sound-alike sentence and picture', async () => {
  const byK = Object.fromEntries(kanji.cards.map(c => [c.kanji, c]));
  const bad = vocab.filter(v => v.ki).filter(v => !byK[v.ki] || !(v.mn || '').includes('^') || !byK[v.ki].story.includes(v.mn.match(/\^[^^]+\^/)[0])).map(v => v.w);
  eq(bad.join(' '), '', 'words whose shared hook is broken');
  eq(vocab.filter(v => v.ki).length > 400, true, 'kun words sharing their kanji\'s hook');
  const p = await page({ cloud: false }, null);
  const r = await p.evaluate(() => { const h = vocabBackHtml(BY_WORD['連れる'], 'learn'); return { img: /data-kanji="連"/.test(h), green: /class="kun">Two Rails</.test(h) }; });
  eq(r.img, true, '連れる shows 連\'s picture'); eq(r.green, true, 'Two Rails in green on the word card');
});

await test('reading passages with indented paragraphs keep tap meanings and underlines', async () => {
  const p = await page({ cloud: false }, null);
  await p.waitForFunction(() => EXAM.read.length > 0);
  const r = await p.evaluate(() => {
    const x = EXAM.read.find(x => x.id === 'rd086'), h = passageHtml(x.text, x.under);
    const lines = x.text.split('\n').filter(l => l.trim()), tappable = lines.filter(l => /class="gl/.test(passageHtml(l, x.under))).length;
    return { tappable, lines: lines.length, ul: (h.match(/\bul\b/g) || []).length };
  });
  eq(r.tappable, r.lines, 'every paragraph has tappable words');
  eq(r.ul > 0, true, 'underlined phrases still underlined');
});

await test('kun sound-alikes are real English words (tools/check_hooks.py; skipped without wordfreq)', async () => {
  const { spawnSync } = await import('child_process');
  if (spawnSync('python3', ['-c', 'import wordfreq']).status !== 0) return;
  const r = spawnSync('python3', [ROOT + 'tools/check_hooks.py'], { encoding: 'utf8' });
  eq(r.status, 0, 'made-up sound-alikes: ' + r.stdout.trim());
});

await test('a word taught in kana shows in kanji once all its kanji are learned (案内), not before', async () => {
  const p = await page({ cloud: false }, null);
  const r = await p.evaluate(() => {
    const v = BY_WORD['案内'], before = vform(v);
    for (const k of v.k) appData.cards[k] = { stability: 5, difficulty: 5, reps: 1, lapses: 0, lastReview: today(), due: today() };
    return { before, after: vform(v), stays: vform(BY_WORD['色々']), left: hookHtml(v.mn, v.w).left.join('') };
  });
  eq(r.before, 'mixed', 'kana before its kanji are learned'); eq(r.after, 'kanji', 'kanji once learned');
  eq(r.stays, 'mixed', '色々 stays kana'); eq(r.left, '', 'hook names both kanji keywords');
});

await test('word-question options are printed in kanji, with hiragana over unstudied kanji (劇場, not げきじょう)', async () => {
  const p = await page({ cloud: false }, null);
  const r = await p.evaluate(() => {
    session = { revealed: false };
    for (const k of '国民両親外出') appData.cards[k] = { stability: 5, difficulty: 5, reps: 3, lapses: 0, lastReview: today(), due: today() };
    const q = { options: ['げきじょう', '国民', '両親', '外出'], w: ['劇場', '国民', '両親', '外出'], answer: 3 };
    return mcOptions({ opts: q.options, answerText: '外出' }, false, false, q);
  });
  eq(/<ruby>劇場?<rt>げき/.test(r), true, '劇 has its reading on top: ' + r.slice(0, 200));
  eq(/<span>外出<\/span>/.test(r), true, 'studied kanji print plain'); eq(/<span>げきじょう/.test(r), false, 'no kana-only option');
});

await test('retention report separates first answers from retries, second scores and optional audits', async () => {
  const p = await page({ cloud: false });
  const r = await p.evaluate(() => {
    const t = today(), events = [];
    const add = (key, ago, extra = {}) => {
      const day = addDays(t, -ago);
      events.push({ id: 'e' + events.length, day, at: Date.parse(day) + events.length, key, skill: 'reading',
        task: 'read', mode: 'recall', grade: 3, correct: true, first: true, elapsed: 7, pred: 0.9, ms: 10000, rt: 2000, ...extra });
    };
    const lesson = { mode: 'learn', grade: 0, first: false, elapsed: null };
    for (const key of ['v:確認', 'v:健康', 'v:赤']) add(key, 37, lesson);
    add('v:青', 29, lesson);  // too new
    add('v:赤', 1, { mode: 'choice', skill: 'spelling' });  // untested for recall
    add('v:確認', 9, { ...lesson, repair: true, practice: true });
    add('v:確認', 8, { retry: true, first: false });
    add('v:確認', 7, { mode: 'assisted', grade: 1, hint: true, correct: false, elapsed: 1 });
    add('v:確認', 6, { elapsed: 1, pred: null });  // cannot erase the day-30 miss
    add('v:健康', 0, { task: 'audit30', practice: true });  // counts for the cohort only
    add('木', 1, { elapsed: 30, rt: 4000 });
    add('水', 1);
    add('水', 1, { task: 'meaningCheck', skill: 'meaning', practice: true, first: false });
    add('空', 1, { elapsed: 0 });
    add('空', 31);
    const empty = retentionStatsHtml();
    appData.events = events.reverse();
    const report = retentionSummary(appData.events, t);
    return { ...report, html: retentionStatsHtml(), empty, csv: eventsCsv(), n: events.length };
  });
  eq(r.cohort.eligible, 3, 'words old enough'); eq(r.cohort.tested, 2, 'exactly one check per tested word');
  eq(r.cohort.ok, 1, 'only one recalled'); eq(r.cohort.ms, 60000, 'tested words only, including retries through first check');
  eq(r.recall.n, 4, 'scheduled delayed recalls'); eq(r.recall.predN, 3, 'only reviews with predictions');
  eq(r.recall.predOk, 2, 'predictions use matched outcomes'); eq(r.choice.n, 1, 'choice counted separately');
  eq(r.skills.meaning.recall.n, 1, 'meaning score'); eq(r.repairMs, 10000, 'repair lesson time');
  eq(r.gaps.map(x => x.n).join(), '2,1,1', 'gap windows'); eq(r.gaps[0].ok, 1, 'hint counts as a miss');
  yes(r.html.includes('60.0</b> words per study hour') && r.html.includes('2.0s'), 'rate and median response time');
  yes(!/NaN|Infinity/.test(r.empty) && r.empty.includes('No checks'), 'empty state');
  eq(r.csv.split('\n').length, r.n + 1, 'CSV includes every event');
  yes(r.csv.includes('v:確認') && r.csv.includes('audit30'), 'CSV preserves words and task');
  await p.context().close();
});


await test('journal round-trips, merges device events once and loads from a clean device', async () => {
  const p = await page({ cloud: false });
  const r = await p.evaluate(async () => {
    const e = appendReviewEvent({ key: 'v:確認', skill: 'reading', task: 'read', mode: 'recall', grade: 3,
      first: true, elapsed: 2, pred: .8642, ms: 1000, rt: 700, correct: true });
    saveLocal();
    const local = loadData().events[0];
    const docs = syncBodies();
    const remoteLog = JSON.parse(docs.events0.rows);
    const f = appendReviewEvent({ ...e, at: e.at + 1, id: '', first: false, repair: true, practice: true, hint: true,
      retry: true, grade: 1, correct: false, pred: null, rt: null });
    mergeRemote({ cards: {}, meta: docs.meta, events: remoteLog });
    const merged = appData.events.map(x => x.id);
    appData = emptyData();
    SYNC.db = { doc: path => ({ get: async () => { const body = docs[path.split('/').pop()]; return { exists: !!body, data: () => body }; } }) };
    await pullRemote();
    const cloud = appData.events[0];
    mergeRemote({ cards: {}, meta: null, events: [f, f] });
    saveLocal();
    const saved = loadData().events[1];
    return { merged, id: e.id, second: f.id, local, cloud, saved };
  });
  yes(r.id !== r.second && r.merged.join() === [r.id, r.second].join(), 'duplicate or missing events');
  eq(JSON.stringify(r.cloud), JSON.stringify(r.local), 'cloud and local event');
  yes(r.local.correct && r.local.first && r.local.key === 'v:確認' && r.local.pred === .8642, 'recall result');
  yes(r.saved.hint && r.saved.retry && r.saved.repair && r.saved.practice && !r.saved.first && !r.saved.correct
    && r.saved.rt === null && r.saved.pred === null, 'practice flags and nulls');
  await p.context().close();
});

await test('rolling journal writes one cloud page per answer and stays below the document limit', async () => {
  const p = await page({ cloud: false });
  const r = await p.evaluate(() => {
    const t = Date.now();
    const add = i => appendReviewEvent({ key: 'v:確認', at: t + i, skill: 'reading', task: 'read',
      mode: 'recall', grade: 3, elapsed: 2, pred: .89434556, ms: 2200, rt: 1300, correct: true, first: true });
    for (let i = 0; i < EVENT_LIMIT; i++) add(i);
    const before = syncBodies();
    add(EVENT_LIMIT);
    const after = syncBodies();
    const pages = Object.keys(after).filter(k => k.startsWith('events'));
    saveLocal();
    const d = loadData();
    return [d.events.length, EVENT_LIMIT, d.events[0].at - t, d.events.at(-1).at - t,
      pages.filter(k => before[k]?.rows !== after[k].rows).length,
      Math.max(...pages.map(k => new TextEncoder().encode(JSON.stringify(after[k])).length))];
  });
  eq(r[0], r[1], 'journal bounded'); eq(r[2], 1, 'oldest evicted'); eq(r[3], r[1], 'latest saved');
  eq(r[4], 1, 'cloud pages changed'); yes(r[5] < 256 * 1024, 'oversized cloud page');
  await p.context().close();
});

await test('full backup restores events, daily snapshot keeps the journal, low storage protects cards', async () => {
  const p = await page({ cloud: false });
  const r = await p.evaluate(() => {
    view = 'more'; render();
    markKnown('続');
    const row = { key: '続', skill: 'reading', task: 'kanji', mode: 'recall', grade: 3, first: true, correct: true };
    appendReviewEvent(row);
    const backup = JSON.stringify(appData);
    takeSnapshot();
    const snapshot = snapshots()[0].data;
    appendReviewEvent(row);
    restore(JSON.stringify(snapshot));
    const kept = appData.events.length;
    restore(backup);
    const restored = appData.events.length;
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function(k, v) {
      if (k === STORAGE_KEY && JSON.parse(v).events.length) throw new DOMException('quota', 'QuotaExceededError');
      return write.call(this, k, v);
    };
    markKnown('読'); saveLocal();
    Storage.prototype.setItem = write;
    return [snapshot.events === undefined, kept, restored, !!loadData().cards['読'], journalShortened,
      appData.events.length, storageOk];
  });
  eq(r.join(), 'true,2,1,true,true,1,true', 'snapshot and low storage safety');
  await p.context().close();
});


await test('all eligible kanji compounds rotate independently of look-alike checks, previews and retries', async () => {
  const p = await page({ cloud: false });
  await p.waitForFunction(() => LOOK.length);
  const r = await p.evaluate(() => {
    for (const k of DECK) appData.cards[k.kanji] = { reps: 2, verified: true };
    let total = 0, seen = 0, bad = [];
    for (const k of DECK) {
      const words = k.vocab.filter(v => v.w.length > 1 && [...v.w].every(ch => !isKanji(ch) || ch === '々' || BY_KANJI[ch]));
      const card = appData.cards[k.kanji], prompts = new Set();
      for (let i = 2; i < 25 && prompts.size < words.length; i++) {
        card.reps = i;
        const q = quizItem('kanji', k);
        if (q.word) {
          if (q.word.w !== quizItem('kanji', k).word.w) throw Error('preview moved cursor');
          prompts.add(q.word.w);
        }
        rememberResult(card, q, { correct: true, mode: 'recall', elapsed: 2 });
      }
      if (words.some(v => !prompts.has(v.w))) bad.push(k.kanji);
      seen += prompts.size; total += words.length;
    }
    const c = appData.cards['三'], turn = c.wordTurn;
    rememberResult(c, focusQuiz('kanji', BY_KANJI['三'], 'readOnly', '三日'), { correct: true });
    return [seen, total, bad, c.wordTurn === turn, unpackCard(packCard(c)).wordTurn === turn];
  });
  yes(r[1] >= 1500, 'deck coverage'); eq(r[0], r[1], 'coverage across the deck');
  eq(r[2].join(), '', 'missing words'); yes(r[3] && r[4], 'cursor survives retries and sync');
});

await test('attempt counts cannot unlock a kanji, a later unassisted pass can, and explicit triage still works', async () => {
  const p = await page({ cloud: false });
  const r = await p.evaluate(() => {
    const k = BY_KANJI['続'], key = '続', q = { type: 'kanji', mode: 'quiz', x: k };
    const check = (grade, mode, delay) => {
      if (delay) appData.cards[key].lastReview = addDays(today(), -1);
      schedule(key, grade, q, { mode, correct: grade > 1, elapsed: delay ? 1 : 0 });
      appData.cards[key] = unpackCard(packCard(appData.cards[key]));
      linkOwnWords(appData);
      return [kanjiReady(key), !!appData.cards['v:続く']].join();
    };
    const result = [check(1,'recall'), check(1,'recall',1), check(3,'recall'), check(3,'choice',1), check(3,'recall',1)];
    markKnown('書');
    return [result, kanjiReady('書'), learnedKanji({ reps: 2, lapses: 2 })];
  });
  eq(r[0].join(' '), 'false,false false,false false,false false,false true,true', 'proof of recall');
  yes(r[1] && !r[2], 'explicit known vs legacy failures');
});

await test('first check, next-day recall, partial success, retry, resume and delayed retest use one schedule', async () => {
  const p = await page({ cloud: false });
  await p.waitForFunction(() => EXAMPLES['確認']);
  const r = await p.evaluate(() => {
    const key = 'v:確認', v = BY_WORD['確認'];
    runQueue([], [{ type: 'vocab', x: v, mode: 'learn' }], 'vocab');
    $('a-learned').click();
    const hidden = !$('sheet').querySelector('[data-opt]') && !!$('show-choices');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: '1' }));
    if (session.revealed) throw Error('keyboard bypass');
    $('show-choices').click();
    const item = session.queue[session.i];
    answerChoice(item.opts.indexOf(item.answerText)); $('a-continue').click();
    const c = appData.cards[key], first = [c.reps, c.due === addDays(today(), 1)];
    closeSheet();
    c.lastReview = addDays(today(), -1);
    runQueue([quizItem('vocab', v)], [], 'vocab');
    const free = session.queue[0].task;
    $('a-reveal').click(); $('only-reading').click();
    const retry = session.queue[session.i].task;
    closeSheet(); resumeSession();
    $('a-reveal').click(); $('answer-bar').querySelector('[data-g="3"]').click();
    const next = quizItem('vocab', v).task, saved = unpackCard(packCard(c));
    return { hidden, first, free, retry, next, reps: c.reps, focus: saved.focus, rows: appData.events.map(e => [e.mode,e.skill,e.grade,e.first]), total: appData.stats.totalReviews };
  });
  yes(r.hidden, 'choices hidden'); eq(r.first.join(), '1,true', 'first overnight gap');
  eq(r.free, 'read', 'next-day recall'); eq(r.retry, 'meaningOnly', 'practice the miss');
  eq(r.focus, 'meaningOnly', 'synced focus'); eq(r.next, r.retry, 'same task next day');
  eq(r.reps, 2, 'single schedule'); eq(r.total, 2, 'one review per first attempt');
  eq(r.rows.map(a => a.join('/')).join(), 'learn/study/0/false,choice/reading/3/true,recall/meaning/1/true,recall/reading/3/false,recall/meaning/3/false', 'journal');
  eq(p.errors.join(), '', 'browser errors');
});

await test('an assisted answer cannot count as an unaided pass, even by keyboard', async () => {
  const p = await page({ cloud: false });
  const r = await p.evaluate(() => {
    const v = BY_WORD['確認'], key = 'v:' + v.w;
    markKnown(key); appData.cards[key].lastReview = addDays(today(), -1);
    runQueue([quizItem('vocab',v)], [], 'vocab');
    $('show-choices').click();
    const q = session.queue[0]; answerChoice(q.opts.indexOf(v.r)); $('a-continue').click();
    const retry = session.queue[session.i], retest = quizItem('vocab',v);
    const e = appData.events[0], check = [e.mode,e.correct,e.hint,e.grade,retry.task,retest.task];
    runQueue([{ type:'vocab', x:v, task:'read', mode:'quiz' }], [], 'vocab');
    $('sheet').querySelector('[data-kt]').click(); $('a-reveal').click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key:'4' }));
    return [check,appData.events.at(-1).grade];
  });
  eq(r[0].join(), 'assisted,false,true,1,readOnly,readOnly','assisted retry');
  eq(r[1], 1, 'keyboard grade after hint'); eq(p.errors.join(), '', 'no page error');
});

await test('held-out context stays off the answer until a later independent check', async () => {
  const p = await page({ cloud: false });
  await p.waitForFunction(() => EXAMPLES['確認']);
  const r = await p.evaluate(() => {
    const v = BY_WORD['確認'], key = 'v:確認', held = transferExample(v);
    for (const k of DECK) markKnown(k.kanji);
    const c = appData.cards[key] = { reps: 2, stability: 5, difficulty: 6, lastReview: addDays(today(), -7) };
    const before = shownExamples(v).some(x => x[0] === held.ja);
    const q = quizItem('vocab',v);
    runQueue([q], [], 'vocab');
    const front = $('s-card').innerHTML;
    $('a-reveal').click(); $('answer-bar').querySelector('[data-g="3"]').click();
    return [before, q.task, front.includes('<u>確認</u>'), !front.includes('かくにん'), unpackCard(packCard(c)).contextSeen,
      shownExamples(v).some(x => x[0] === held.ja)];
  });
  eq(r.join(), 'false,sentence,true,true,true,true', 'context visibility');
});

await test('difficult words fade cues, recover after two delayed passes, and retain lifetime counts', async () => {
  const p = await page({ cloud: false });
  const r = await p.evaluate(() => {
    const key = 'v:確認', c = appData.cards[key] = { reps: 5, stability: 2, difficulty: 6, lapses: 3, lastReview: addDays(today(), -1) };
    view = 'stats'; render(); $('go-repair').click(); $('a-repair').click();
    const cue = () => session.queue[session.i].cueLevel;
    const levels = [cue()];
    $('fade-cue').click(); $('a-reveal').click(); $('a-continue').click(); levels.push(cue());
    $('fade-cue').click(); $('a-reveal').click(); $('a-continue').click(); levels.push(cue());
    const reps = c.reps;
    $('a-reveal').click(); grade(3);
    const recovery = [needsRepair(c)];
    for (let i = 0; i < 2; i++) {
      c.lastReview = addDays(today(), -1); runQueue([quizItem('vocab', BY_WORD['確認'])], [], 'vocab');
      $('a-reveal').click(); grade(3); recovery.push(needsRepair(c));
    }
    return [levels, reps, recovery, c.lapses, needsRepair(unpackCard(packCard(c)))];
  });
  eq(r[0].join(), '2,1,0', 'less assistance'); eq(r[1], 5, 'repair left schedule alone');
  eq(r[2].join(), 'true,true,false', 'graduation'); eq(r[3], 3, 'lifetime lapses preserved'); eq(r[4], false, 'synced recovery');
});

await test('skills adapt, optional audio can be skipped and thirty-day audits do not reschedule', async () => {
  const p = await page({ cloud: false });
  await p.waitForFunction(() => EXAMPLES['確認']);
  const r = await p.evaluate(() => {
    const key = 'v:確認', v = BY_WORD['確認'];
    const c = appData.cards[key] = { reps: 6, contextSeen: true, stability: 8, difficulty: 6, lastReview: addDays(today(), -7) };
    const add = e => appendReviewEvent({ key, grade: 1, mode: 'recall', first: true, elapsed: 7, correct: false, ...e });
    add({ grade:0, day:addDays(today(), -30), at:Date.now()-300000, mode:'learn', skill:'study', ms:13000 });
    add({ skill:'listening', day:addDays(today(), -7), task:'hear' });
    appData.settings.audioReviews = true; REC = { [sayText(v.w, v.r)]: 'test' };
    const q = quizItem('vocab',v);
    const before = JSON.stringify(c);
    runQueue([q], [], 'vocab'); const audio = q.task; $('skip-sound').click();
    const fallback = session.queue[0].task;
    closeSheet(); parked = null;
    view = 'stats'; render(); $('audit-30').click(); $('a-reveal').click(); grade(3);
    return [audio, fallback, JSON.stringify(c) === before, auditWords().length, retentionSummary(appData.events).cohort.ok];
  });
  eq(r.join(), 'hear,meaningOnly,true,0,1', 'listening fallback and audit');
});

await test('model choice preserves existing dates, schedules with FSRS 6 and limits exam intervals', async () => {
  const p = await page({ cloud: false });
  const r = await p.evaluate(() => {
    const t = today(); appData.settings.examDate = addDays(t, 120);
    markKnown('一'); const old = appData.cards['一'].due;
    view = 'more'; render(); const picker = $('set-scheduler');
    picker.value = '6'; picker.dispatchEvent(new Event('change', { bubbles: true }));
    schedule('v:確認', 3);
    const defaults = [appData.cards['一'].due === old, loadData().settings.scheduler, appData.cards['v:確認'].stability, maxInterval()];
    for (let i = 0; i < 220; i++) appendReviewEvent({ key: 'v:確認', grade: 3, first:true, elapsed:1, mode:'recall', skill:'reading', correct:true });
    $('compare-models').click(); $('apply-personal').click();
    const personal = loadData().settings.scheduler;
    appData.settings.examDate = addDays(t, 10);
    return [...defaults,personal,maxInterval(),retention()];
  });
  eq(r.join(), 'true,6,2.3065,180,personal,45,0.95', 'opt-in, profile and exam');
});


await test('kana and mixed context checks show the learned reading and score only meaning', async () => {
  const p = await page({ cloud: false });
  await p.waitForFunction(() => EXAMPLES['田舎'] && EXAMPLES['たしか']);
  const rows = await p.evaluate(() => {
    const results = [];
    for (const w of ['田舎', 'たしか']) {
      const x = BY_WORD[w], key = 'v:' + w;
      appData.cards[key] = { reps: 2, stability: 3, difficulty: 4, lastReview: addDays(today(), -3) };
      for (const task of ['sentence', 'audit30']) {
        const audit = task === 'audit30', before = appData.events.length;
        const item = { type: 'vocab', x, mode: 'quiz', task, audit, practiceOnly: audit,
          target: audit ? null : transferExample(x) };
        runQueue([item], [], 'vocab');
        const cue = $('s-card').querySelector(audit ? '.word-front' : 'u')?.textContent;
        $('a-reveal').click();
        const partial = !!$('only-reading') || !!$('only-meaning');
        $('answer-bar').querySelector('[data-g="3"]').click();
        results.push({ task, w, cue, expected: x.r, partial,
          scores: appData.events.slice(before).map(e => [e.task, e.skill, e.correct].join('/')) });
      }
    }
    return results;
  });
  for (const r of rows) {
    eq(r.cue, r.expected, r.w + ' cue for ' + r.task);
    eq(r.partial, false, 'no reading grade on a meaning-only prompt');
    eq(r.scores.join(), r.task + '/meaning/true', 'one score for ' + r.w);
  }
  eq(p.errors.join(), '', 'browser errors');
  await p.context().close();
});

await test('partial probes keep a 30-day check pending and a full result prevents another audit', async () => {
  const p = await page({ cloud: false });
  const r = await p.evaluate(() => {
    const t = today(), key = 'v:確認';
    markKnown(key);
    const add = (task, age, extra = {}) => {
      const day = addDays(t, -age);
      appendReviewEvent({ key, task, skill: 'reading', day, at: Date.parse(day) + appData.events.length,
        mode: 'recall', grade: 3, correct: true, first: true, elapsed: 2, ms: 1000, ...extra });
    };
    add('vocab', 36, { mode: 'learn', grade: 0, first: false, elapsed: null, correct: false });
    add('hear', 6, { skill: 'listening' });
    add('meaningOnly', 5, { skill: 'meaning' });
    add('readOnly', 4);
    const state = () => {
      const { cohort: c } = retentionSummary(appData.events, t);
      return [c.eligible, c.tested, c.ok, c.ms, auditWords().includes(key)].join('/');
    };
    const before = state();
    add('read', 2, { mode: 'assisted', hint: true, grade: 1, correct: false });
    const after = state();
    add('audit30', 1, { practice: true });
    return [before, after, state()];
  });
  eq(r[0], '1/0/0/0/true', 'single skills do not establish full recall');
  eq(r[1], '1/1/0/5000/false', 'first full check counts and includes earlier practice time');
  eq(r[2], r[1], 'a later audit cannot replace that miss');
  await p.context().close();
});

await test('skipping a failed listening retest keeps its strength, next-day due date and pending skill', async () => {
  const p = await page({ cloud: false });
  const r = await p.evaluate(() => {
    const x = BY_WORD['学校'], key = 'v:' + x.w, t = today();
    const c = appData.cards[key] = { reps: 5, contextSeen: true, stability: 3, difficulty: 4,
      lapses: 1, focus: 'hear', lastReview: addDays(t, -3), due: t };
    REC = { [sayText(x.w, x.r)]: 'test' };
    appData.settings.audioReviews = true;
    runQueue([quizItem('vocab', x)], [], 'vocab');
    $('skip-sound').click(); $('a-reveal').click();
    $('answer-bar').querySelector('[data-g="4"]').click();
    const e = appData.events.at(-1), saved = loadData().cards[key];
    const skipped = [saved.reps, saved.stability, saved.difficulty, saved.lastReview === addDays(t, -3),
      saved.due === addDays(t, 1), saved.focus, e.practice, e.first, appData.stats.totalReviews];
    appData.settings.audioReviews = false;
    const written = quizItem('vocab', x);
    runQueue([written], [], 'vocab');
    $('a-reveal').click(); $('answer-bar').querySelector('[data-g="3"]').click();
    appData.settings.audioReviews = true;
    return [skipped, written.task, unpackCard(packCard(c)).focus, quizItem('vocab', x).task];
  });
  eq(r[0].join(), '5,3,4,true,true,hear,true,false,0', 'practice cannot push the retest away');
  eq(r[1], 'read', 'normal written review when audio disabled');
  eq(r[2], 'hear', 'written success leaves listening pending through sync');
  eq(r[3], 'hear', 're-enabled listening comes first');
  eq(p.errors.join(), '', 'browser errors');
  await p.context().close();
});

await test('a failed journal page preserves verified cards and blocks writes until a clean pull', async () => {
  const p = await page({ cloud: false });
  const r = await p.evaluate(async () => {
    const t = today(), writes = [], states = [];
    const local = appendReviewEvent({ key: 'v:確認', grade: 3, skill: 'reading', mode: 'recall', task: 'read', first: true });
    const row = packEvent({ ...local, id: 'remote-only', key: 'v:健康' });
    const docs = { meta: { journal: { start: 0, pages: [0] } }, cards0: { cards: {} }, events0: { rows: JSON.stringify([row]) } };
    let failure;
    SYNC.db = { doc: path => {
      const name = path.split('/').pop();
      return {
        get: async () => {
          if (name === 'events0' && failure === 'network') throw Error('unreachable');
          if (name === 'events0' && failure === 'missing') return { exists: false };
          if (name === 'events0' && failure === 'invalid') return { exists: true, data: () => ({ rows: JSON.stringify([[row[0],row[1],'bad-date',...row.slice(3)]]) }) };
          if (name === 'events0' && failure === 'malformed') return { exists: true, data: () => ({ rows: '{' }) };
          return { exists: !!docs[name], data: () => docs[name] };
        },
        set: async () => { writes.push(name); }
      };
    } };
    for (failure of ['network', 'missing', 'malformed', 'invalid']) {
      const n = 5 + states.length;
      docs.cards0.cards['v:健康'] = [8, 5, n, 0, t, addDays(t, 5), 0];
      let refused = false;
      try { await pullRemote(); } catch { refused = true; }
      await flushSync();
      const saved = loadData();
      states.push([refused, SYNC.journalBlocked, saved.cards['v:健康']?.reps === n,
        saved.events.length === 1 && saved.events[0].id === local.id, writes.length]);
    }
    failure = null;
    await pullRemote(); await flushSync();
    return [states, SYNC.journalBlocked, appData.events.map(e => e.id).sort().join() === [local.id, row[0]].sort().join(),
      writes.includes('events0')];
  });
  for (const state of r[0]) eq(state.join(), 'true,true,true,true,0', 'no writes or lost progress on journal failure');
  eq(r.slice(1).join(), 'false,true,true', 'clean pull merges both journals and resumes writes');
  eq(p.errors.join(), '', 'browser errors');
  await p.context().close();
});


await test('short rounds prioritize due cards, cap retries and remember active days after a break', async () => {
  const p = await page({ cloud: false });
  await p.setViewportSize({ width: 320, height: 760 });
  const r = await p.evaluate(() => {
    const t = today();
    for (const d of [2,4,6,7]) appData.history[addDays(t, -d)] = 5;
    for (const x of DECK.slice(0, 6)) {
      markKnown(x.kanji);
      Object.assign(appData.cards[x.kanji], { lastReview: addDays(t, -7), due: t });
    }
    appData.planDay = null; planCache = null;
    view = 'more'; render();
    const set = (id, v) => { const el = $(id); el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); };
    set('set-round', '3'); set('set-week', '4');
    view = 'planner'; render();
    const before = [journey().count, journey().returning, journey().goal, loadData().settings.shortRound,
      !!$('quick-round'), document.documentElement.scrollWidth <= 320];
    $('quick-round').click();
    const size = session.queue.length, due = session.queue.every(it => it.mode === 'quiz');
    for (let i = 0; i < 9 && session.i < session.queue.length; i++) {
      $('a-reveal').click(); $('answer-bar').querySelector('[data-g="1"]').click();
    }
    const after = [size, due, session.i, appData.history[t], journey().count, journey().n,
      $('sheet').textContent.includes('Short round complete'), $('sheet').textContent.includes('Weekly goal met')];
    $('s-finish').click(); view = 'more'; render(); $('set-journey').click();
    view = 'planner'; render();
    return [before, after, !document.querySelector('.journey') && !loadData().settings.showJourney];
  });
  eq(r[0].join(), '3,true,4,3,true,true', 'flexible week and settings');
  eq(r[1].join(), '3,true,6,3,4,0,true,true', 'one retry each, weekly goal, no stamp');
  eq(r[2], true, 'optional display'); eq(p.errors.join(), '', 'page errors');
});

await test('station stamps count distinct unaided recalls, survive a merge and upgrade by delay', async () => {
  const p = await page({ cloud: false });
  const r = await p.evaluate(() => {
    const key = '一', k = BY_KANJI[key], item = { type: 'kanji', x: k, mode: 'quiz' };
    markKnown(key);
    const c = appData.cards[key], ev = { mode: 'recall', elapsed: 7, correct: true, first: true };
    for (const patch of [{ elapsed:0 }, { first:false }, { mode:'choice' }, { retry:true }, { practice:true }, { hint:true }, { correct:false }])
      awardRecall(c, item, { ...ev, ...patch });
    for (const task of ['hear', 'meaningOnly', 'readOnly']) awardRecall(c, { type:'vocab', task, x:BY_WORD['確認'] }, ev);
    const before = journey().n;
    c.lastReview = addDays(today(), -7);
    runQueue([item], [], 'kanji');
    $('a-reveal').click(); $('answer-bar').querySelector('[data-g="3"]').click();
    const first = [journey().n, journey().week, journey().month, unpackCard(packCard(c)).stamp,
      $('sheet').textContent.includes('Tokyo stamp earned'), $('sheet').textContent.includes('after 7 days')];
    const old = { ...c, reps: c.reps - 1, stamp:30 };
    mergeRemote({ cards:{ [key]:old } });
    mergeRemote({ cards:{ [key]:{ ...c, reps: c.reps + 1, stamp:1 } } });
    awardRecall(appData.cards[key], item, ev);
    appData.events = []; saveLocal();
    return [before, first, journey().n, journey().month, loadData().cards[key].stamp];
  });
  eq(r[0], 0, 'strict qualification'); eq(r[1].join(), '1,1,0,7,true,true', 'first station and recall');
  eq(r.slice(2).join(), '1,1,30', 'highest level after merge and journal rollover');
  eq(p.errors.join(), '', 'page errors');
});

await test('a new learner can resume a finite round and prerequisites fit the card limit', async () => {
  const p = await page({ cloud: false });
  const r = await p.evaluate(() => {
    const x = DECK.find(k => deckParts(k).length >= 2);
    runQueue([], [{ type:'kanji', x, mode:'learn' }], 'all', [], 1);
    const bounded = session.queue.length === 1 && session.queue[0].x !== x;
    session = null; closeSheet(); view = 'planner'; render();
    $('quick-round').click();
    const n = session.queue.length;
    closeSheet();
    const canResume = !!$('go-resume') && !$('quick-round');
    $('go-resume').click();
    let safety = 25, lessons = 0;
    while (session.i < session.queue.length && --safety) {
      if (session.queue[session.i].mode === 'learn') { lessons++; $('a-learned').click(); }
      else grade(1);
    }
    return [bounded, n, canResume, lessons, session.i, !!$('s-finish'), journey().n];
  });
  eq(r.join(), 'true,5,true,5,15,true,0', 'five lessons, checks and one retry per card');
  eq(p.errors.join(), '', 'page errors');
});

await test('everyday stats use distinct scenes, answered days, logged minutes and observed review times', async () => {
  const p = await page({ cloud: false });
  await p.setViewportSize({ width: 320, height: 750 });
  const r = await p.evaluate(() => {
    const t = today(), ago = n => addDays(t, -n);
    const empty = nightInsightsHtml(), days = {};
    appData.night = { days, solved: { fresh: ago(89), old: ago(90), future: ago(-1) } };
    days[t] = { start: 1, evening: 1, via: 1, ids: { a: 2, '@warm': 1 }, minutes: 0 };
    days[ago(1)] = { start: 1, via: 1, ids: {}, minutes: 40 };
    days[ago(2)] = { start: 1, ids: { a: 1, b: 1 } };
    days[ago(6)] = { start: 1, via: 1, ids: { '@audio': 2 } };
    days[ago(7)] = { minutes: 50 };
    days[ago(14)] = { minutes: 300 };
    days[ago(89)] = { start: 1, evening: 1, ids: { c: 1 } };
    days[ago(90)] = { start: 1, evening: 1, ids: { d: 1 } };
    days[ago(-1)] = { evening: 1, ids: { a: 1 } };
    appData.cards = {
      'v:確認': { stability: 21, reps: 8, recovered: 2, lapses: 3, lastReview: ago(40), due: ago(-30) },
      'v:健康': { stability: 15, reps: 7, recovered: 1, lapses: 3, lastReview: ago(40), due: ago(-6) },
      '木': { recovered: 2, lapses: 4 }
    };
    appData.events = [2000, 8000, 60000].map((ms, i) => ({ at: i, day: t, key: '木', first: true,
      ms, elapsed: 3, mode: 'recall', grade: 3, practice: i === 2 }));
    const s = nightInsightSummary(t, [{ kind: 'office', id: 'a', word: '確認' }, { kind: 'office', id: 'b', word: '確認' },
      { kind: 'nursery', id: 'c', word: '健康' }, { kind: 'nursery', id: 'd' }]);
    const host = document.createElement('div');
    host.className = 'wrap stack';
    host.innerHTML = nightInsightsHtml();
    document.body.append(host);
    return { ...s, empty, text: host.textContent, fits: host.scrollWidth <= host.clientWidth };
  });
  eq(r.active, 4, 'answered days'); eq(r.evenings, 2, 'evening answers'); eq(r.shortcut, 2, 'answered shortcut days');
  eq(r.episodes, 1, 'episodes in rolling window');
  eq(r.groups[0].tried, 2, 'unique work scenes'); eq(r.groups[0].right, 1, 'latest tries only');
  eq(r.groups[1].tried, 1, '90-day boundary'); eq(r.groups[1].total, 2, 'nursery coverage');
  eq(r.weeks[0].avg, 20, 'zero is a logged day'); eq(r.weeks[1].avg, 50, 'previous logged average');
  eq(r.office, 1, 'distinct work words'); eq(r.mastered, 1, 'existing mastery rule'); eq(r.recovered, 1, 'recovered words');
  eq(r.deferred, 1, 'only next reviews crossing weekly boundary'); eq(r.medianMs, 5000, 'median omits practice');
  yes(!/NaN|Infinity/.test(r.empty + r.text) && r.text.includes('30 min less'), 'empty state and manual delta');
  yes(r.fits, 'narrow screen');
});


await test('evening content references the live vocabulary deck and fits a narrow phone', async () => {
  const p = await page({ cloud:false });
  await p.setViewportSize({ width:320, height:640 });
  const result = await p.evaluate(() => {
    const check = q => q.ja && q.note && q.ask && q.choices.length === 3 && new Set(q.choices).size === 3;
    const sceneIds = NIGHT_SCENES.map(x => x.id);
    const picture = q => q.art.includes('<svg') && q.wrong.every(w => BY_WORD[w]) &&
      new Set([q.word, ...q.wrong]).size === 3;
    const valid = [...NIGHT_SCENES,...NIGHT_PICTURES].filter(q =>
      BY_WORD[q.word]?.r !== q.reading && !BY_WORD[q.word]?.ar?.includes(q.reading));
    const ids = NightState.merge({days:{[today()]:{ids:Object.fromEntries(sceneIds.map(id=>[id,1]))}}}).days[today()].ids;
    for (const x of DECK) { markKnown(x.kanji); appData.cards[x.kanji].stamp = 1; }
    for (const x of VOCAB) { markKnown('v:'+x.w); appData.cards['v:'+x.w].stamp = 1; }
    Evening.open('journal');
    const dlg = $('night-dialog');
    const fits = STATIONS.every((_,i) => {
      dlg.querySelector('[data-stop="'+i+'"]').click();
      return dlg.querySelector('.eve-art svg') && dlg.scrollWidth <= dlg.clientWidth && $('eve-note');
    });
    return [new Set(sceneIds).size, Object.keys(ids).length, NIGHT_SCENES.every(check),
      NIGHT_STORIES.length, new Set(NIGHT_STORIES.map(q => q.id)).size,
      NIGHT_STORIES.every(s => s.clues.length === 3 && s.clues.every(check) && s.ending),
      NIGHT_PICTURES.length, NIGHT_PICTURES.every(picture), NIGHT_STOPS.length, fits, valid.map(q=>q.word).join()];
  });
  eq(result.join(), '60,60,true,21,21,true,24,true,16,true,', 'content checks');
  eq(p.errors.join(), '', 'page errors');
});

await test('one easy card counts an active day without changing any scheduled study', async () => {
  const p = await page({ cloud:false });
  const result = await p.evaluate(() => {
    markKnown('一');
    const snapshot = () => JSON.stringify([appData.cards, appData.events, appData.studySec, appData.history, appData.stats]);
    const before = snapshot();
    Evening.open('night');
    const easy = document.querySelector('.eve-ja')?.textContent;
    const untouched = journey().count;
    document.querySelector('[data-pick]').click();
    const exit = $('eve-actions').querySelector('button');
    const text = exit.textContent;
    exit.click();
    const done = !Evening.isOpen();
    Evening.open('night');
    for (let i=0; i<3; i++) {
      document.querySelector('[data-pick]').click();
      document.querySelector('[data-eve="next"]').click();
    }
    return [easy, untouched, text, done, !!document.querySelector('.eve-end'), journey().count, journey().n, snapshot()===before];
  });
  eq(result.join(), '一,0,Done for tonight,true,true,1,0,true', 'easy start and stop');
  eq(p.errors.join(), '', 'page errors');
});

await test('discovery needs an answer to advance, supports swipe and quiet audio, and never farms points', async () => {
  const p = await page({ cloud:false });
  const r = await p.evaluate(() => {
    const dlg = $('night-dialog'), btn = sel => dlg.querySelector(sel).click();
    const swipe = () => {
      for (const [name,x] of [['touchstart',220],['touchend',60]]) {
        const t = new Touch({identifier:1,target:dlg,clientX:x,clientY:80});
        dlg.dispatchEvent(new TouchEvent(name, {touches:[t],changedTouches:[t]}));
      }
    };
    Evening.open('discover');
    const title = () => dlg.querySelector('.eve-label').textContent;
    const first = title();
    swipe();
    const locked = title() === first;
    const steps = [];
    for (let i=0; i<5; i++) {
      steps.push(title());
      if (i===4) btn('[data-eve="text"]');
      btn('[data-pick]'); swipe();
    }
    const end = !!dlg.querySelector('.eve-end');
    Evening.open('discover');
    const switchTo = kind => { $('eve-topic').value = kind; $('eve-topic').dispatchEvent(new Event('change',{bubbles:true})); };
    // Keep the order stable when repeating a scene on the same day, whichever scenes the first five drew.
    Math.random = () => 0.999999; delete NightState.current().ids[NIGHT_SCENES.find(q=>q.kind==='sign').id];
    const all = ['office','nursery','daily','kanji','image','pairs','audio','sign'].every(kind => {
      switchTo(kind); return dlg.querySelectorAll('.eve-progress i').length === 5;
    });
    const shown = dlg.querySelector('.eve-ja').cloneNode(true); shown.querySelectorAll('rt').forEach(x=>x.remove());   // without the furigana
    const item = NIGHT_SCENES.find(q=>q.ja === shown.textContent);
    const choose = i => [...dlg.querySelectorAll('[data-pick]')].find(b=>b.lastChild.textContent===item.choices[i]).click();
    choose(0);
    const before = Object.keys(appData.night.found).length;
    for (const scene of NIGHT_SCENES.filter(q=>q.kind==='sign')) NightState.current().ids[scene.id] ||= 2;
    switchTo('sign');
    choose(1);
    return [locked,steps[1],steps[2],steps[4],end,all,NightState.current().ids[item.id],Object.keys(appData.night.found).length===before,appData.events.length];
  });
  eq(r.join(), 'true,Picture quiz,Look-alikes,By ear,true,true,1,true,0', 'discovery');
  eq(p.errors.join(), '', 'page errors');
});

await test('daily mystery resumes at the unanswered clue, keeps the ending and advances on a new day', async () => {
  const p = await page({ cloud:false });
  await p.goto(URL_+'#mystery');
  await p.click('[data-pick="0"]');
  await p.reload();
  await p.click('#path-more'); await p.evaluate(() => document.querySelectorAll('.more-box').forEach(d => { d.open = true; }));
  await p.click('[data-evening="mystery"]');
  const r = await p.evaluate(() => {
    const dlg = $('night-dialog'), btn = sel => dlg.querySelector(sel).click();
    const resumed = dlg.innerText.includes('Clue 2 / 3');
    for (let i=0;i<2;i++) { btn('[data-pick]'); btn('[data-eve="next"]'); }
    const finish = dlg.innerText.includes(NIGHT_STORIES[0].ending);
    Evening.open('mystery');
    const count = NightState.current().answers.length;
    const stable = !!dlg.querySelector('.eve-end');
    appData.night.days[addDays(today(),-1)] = NightState.current();
    delete appData.night.days[today()];
    Evening.open('mystery');
    return [resumed,finish,count,stable,Object.keys(appData.night.solved).length,NightState.current().story];
  });
  eq(r.join(), 'true,true,3,true,1,1', 'one episode each day');
  eq(p.errors.join(), '', 'page errors');
});

await test('a recovered word unlocks an illustrated keepsake and a safely editable journal entry', async () => {
  const p = await page({ cloud:false });
  const result = await p.evaluate(() => {
    const x = BY_WORD['健康'], key = 'v:健康';
    const it = {type:'vocab', task:'read', x};
    const ev = {first:true,correct:true,mode:'recall',elapsed:3};
    appData.cards[key] = {reps:7, lapses:3, stability:4, difficulty:5, lastReview:addDays(today(),-3), recovered:1};
    schedule(key,3,it,ev);
    Evening.open('journal');
    $('eve-note').value = '東京 <img src=x onerror=alert(1)>';
    document.querySelector('[data-eve="save-note"]').click();
    return [appData.night.arrivals[0]===today(),appData.night.memories[x.w]===today(), !!document.querySelector('#eve-keepsake svg')];
  });
  eq(result.join(),'true,true,true','earned a stamp and keepsake');
  await p.reload();
  await p.click('#path-more'); await p.evaluate(() => document.querySelectorAll('.more-box').forEach(d => { d.open = true; }));
  await p.click('[data-evening="journal"]');
  eq(await p.inputValue('#eve-note'),'東京 <img src=x onerror=alert(1)>','note retained as text');
  eq(await p.locator('#night-dialog img').count(),0,'HTML stays escaped');
  eq(p.errors.join(), '', 'page errors');
});

await test('an evening window handles midnight and automatic opening defers to active study', async () => {
  const p = await page({ cloud:false });
  const result = await p.evaluate(() => {
    Object.assign(appData.settings,{nightFrom:'22:00',nightTo:'05:00',nightAuto:true});
    const checks = [21,22,0,4,5].map(h=>NightState.inWindow(new Date(2026,2,2,h)));
    const now = new Date();
    appData.settings.nightFrom = now.toTimeString().slice(0,5);
    appData.settings.nightTo = new Date(+now+3600000).toTimeString().slice(0,5);
    saveData();
    return checks;
  });
  eq(result.join(),'false,true,true,true,false','overnight range');
  await p.reload();
  await p.click('#night-close');
  await p.click('#path-more'); await p.evaluate(() => document.querySelectorAll('.more-box').forEach(d => { d.open = true; }));
  await p.click('#path-planner');
  await p.click('#quick-round');
  await p.evaluate(()=>saveSession());
  await p.reload();
  await p.waitForFunction(()=>!!session);
  eq(await p.evaluate(()=>!Evening.isOpen() && !!session.queue.length),true,'active study wins');
  await p.goto(URL_+'?direct#night');
  await p.waitForSelector('#night-dialog[open]');
  eq(await p.evaluate(()=>!!parked && !session && JSON.parse(localStorage.getItem(SESSION_KEY)).parked),true,'direct link parks');
  await p.click('#night-close');
  await p.click('#go-resume');
  eq(await p.evaluate(()=>session.i),0,'resumed ungraded item');
  eq(p.errors.join(), '', 'page errors');
});

await test('a shortcut in a second tab preserves both histories even with storage events delayed', async () => {
  const p = await page({ cloud:false });
  const q = await p.context().newPage();
  await q.addInitScript(()=>addEventListener('storage',e=>e.stopImmediatePropagation(),true));
  await q.goto(URL_+'#pause');
  await q.waitForSelector('#night-dialog[open]');
  eq(await q.evaluate(()=>nightInsightSummary().shortcut),0,'no credit for launch');
  await q.click('[data-pick="0"]');
  await p.evaluate(()=>{
    markKnown('雲');
    appendReviewEvent({key:'雲',grade:3,skill:'reading',task:'bare',mode:'recall',first:true});
    saveData();
  });
  await q.click('[data-eve="next"]');
  await q.click('[data-pick="1"]');
  const r=await p.evaluate(()=>{
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return [!!saved.cards['雲'],saved.events.length,saved.night.days[today()].via,saved.night.days[today()].start];
  });
  eq(r.join(),'true,1,1,1','graded answer plus shortcut activity');
  await q.reload();
  await q.waitForFunction(()=>DECK.length);
  eq(await q.evaluate(()=>nightInsightSummary().shortcut),1,'one shortcut day');
  eq(p.errors.join(), '', 'page errors');
});

await test('an explicit shortcut waits for exam items to load before re-saving the parked queue', async () => {
  const p = await page({ cloud:false });
  await p.waitForFunction(()=>EXAM.qr.length);
  const id = await p.evaluate(()=>{
    const x = EXAM.qr[0];
    session = {kind:'study',queue:[{type:'exam',x},{type:'kanji',x:DECK[0],mode:'learn'}],i:0};
    saveSession();
    return x.id;
  });
  await p.route('**/exam.json',async route=>{await new Promise(done=>setTimeout(done,300));await route.continue();});
  await p.goto(URL_+'?exam#pause');
  await p.waitForSelector('#night-dialog[open]');
  await p.waitForFunction(()=>!!parked);
  const state=await p.evaluate(()=>[parked.queue.length,parked.queue[0].x.id,JSON.parse(localStorage.getItem(SESSION_KEY)).s.queue[0].x]);
  eq(state.join(),[2,id,id].join(),'current question retained');
  await p.click('#night-close');
  await p.evaluate(()=>{startMock();saveSession();});
  await p.goto(URL_+'?mock#journal');
  await p.waitForFunction(()=>!!parked);
  eq(await p.evaluate(()=>parked.kind==='mock' && !!parked.pausedAt),true,'mock timer paused');
  eq(p.errors.join(), '', 'page errors');
});

await test('social minutes preserve zero, support deletion and merge by edit time', async () => {
  const p = await page({ cloud:false });
  await p.click('#path-more'); await p.evaluate(() => document.querySelectorAll('.more-box').forEach(d => { d.open = true; }));
  await p.click('[data-view="stats"]');
  const result = await p.evaluate(()=>{
    const write = v => {
      $('night-log-min').value = v;
      $('night-minutes').requestSubmit();
      return nightInsightSummary().weeks[0].avg;
    };
    const zero = write('0'), total = write('33'), cleared = write('');
    const stale = {days:{[today()]:{minutes:99,minutesAt:1}}};
    return [zero,total,cleared===null,NightState.merge(appData.night,stale).days[today()].minutes===null,journey().count];
  });
  eq(result.join(),'0,33,true,true,0','manual minutes');
  eq(p.errors.join(), '', 'page errors');
});

await test('account sync waits for remote cards and protects an unreadable evening document', async () => {
  const p = await page({cloud:false});
  await p.addInitScript(fakeClaude, {docs:{meta,cards0:{cards}},hold:true});
  await p.goto(URL_+'?loading#night');
  await p.waitForFunction(()=>DECK.length);
  eq(await p.evaluate(()=>SYNC.waiting && !Evening.isOpen()),true,'gate while loading');
  await p.evaluate(()=>window.__letSyncRun());
  await pulled(p);
  await p.waitForSelector('#night-dialog[open] .eve-big');
  await p.click('[data-pick="0"]');
  const result = await p.evaluate(async ()=>{
    clearTimeout(SYNC.timer);
    const docs = syncBodies(), writes = [];
    const original = docs.evening;
    docs.evening = {records:'{'};
    SYNC.db = {doc:path=>{
      const name = path.split('/').pop();
      return {get:async()=>({exists:!!docs[name],data:()=>docs[name]}),set:async()=>writes.push(name)};
    }};
    let blocked = false;
    try { await pullRemote(); } catch { blocked = SYNC.journalBlocked; }
    await flushSync();
    const refused = writes.length === 0;
    appData.night = NightState.blank();
    appData.night.notes[0] = {text:'東京', at:2};
    docs.evening = original;
    await pullRemote();
    await flushSync();
    return [blocked,refused,!!NightState.current().start,appData.night.notes[0].text,writes.includes('evening')];
  });
  eq(result.join(),'true,true,true,東京,true','merge and retry');
  eq(p.errors.join(), '', 'page errors');
});

await test('restoring pre-evening progress preserves the journal and clears obsolete study queues', async () => {
  const p = await page({ cloud:false });
  const result = await p.evaluate(()=>{
    view = 'more'; render();
    appData.night.notes[0] = {text:'東京', at:1};
    markKnown('一');
    const backup = JSON.stringify(appData);
    session = {kind:'study',queue:[{type:'kanji',x:DECK[0],mode:'learn'}],i:0};
    saveSession(); parked = session; session = null;
    restore(JSON.stringify({cards:{}}));
    const before = [!parked,!localStorage.getItem(SESSION_KEY),!appData.cards['一'],appData.night.notes[0].text];
    appData.night.notes[0].text = 'changed';
    restore(backup);
    return [...before, !!appData.cards['一'], appData.night.notes[0].text];
  });
  eq(result.join(),'true,true,true,東京,true,東京','legacy and complete restores');
  eq(p.errors.join(), '', 'page errors');
});

await test('cancelling while sync is pending does not start a surprise round', async () => {
  const p = await page({cloud:false});
  await p.addInitScript(fakeClaude, {docs:{meta,cards0:{cards}},hold:true});
  await p.goto(URL_+'?cancel');
  await p.click('#path-more'); await p.evaluate(() => document.querySelectorAll('.more-box').forEach(d => { d.open = true; }));
  await p.click('[data-evening="night"]');
  await p.click('#modal-close');
  await p.evaluate(()=>window.__letSyncRun());
  await pulled(p);
  await p.waitForFunction(()=>!SYNC.busy);
  eq(await p.evaluate(()=>Evening.isOpen()),false,'cancel respected');
  eq(p.errors.join(), '', 'page errors');
});

await test('Study now with a backlog: one easy card then the most-forgotten, and later trips add a new card or a verb-form question', async () => {
  const cards = {};
  const ws = vocab.filter(v => !v.vc && v.w.length > 1).slice(0, 40).map(v => 'v:' + v.w);
  ws.forEach((k, i) => { cards[k] = { stability: 2 + i, difficulty: 5, reps: 3, lapses: 0, lastReview: daysAgo(20), due: daysAgo(5) }; });
  const p = await page({ cloud: false }, { version: 3, cards, stats: {}, settings: {}, history: {}, newByDay: {}, triaged: {} });
  const r = await p.evaluate(() => { const rec = it => recall(appData.cards[keyOf(it.type, it.x)]);
    const all = Object.values(appData.cards).map(recall).sort((a, b) => a - b);
    $('study-now').click(); const q1 = session.queue.slice(); const first = { n: q1.length, types: q1.map(it => it.type + ':' + it.mode).join(), easy: rec(q1[0]) >= all[all.length - 2], hard: q1.slice(1, 4).filter(it => rec(it) <= all[4]).length };
    session = null; NightState.current().trip = 1;
    $('study-now').click(); const second = session.queue.map(it => it.type === 'conj' ? 'conj' : it.mode).join(); session = null;
    NightState.current().trip = 2;
    $('study-now').click(); const third = session.queue.map(it => it.type === 'conj' ? 'conj' : it.mode).join(); session = null;
    return { first, second, third, cards: Object.keys(appData.cards).length }; });
  eq(r.first.types, 'vocab:quiz,vocab:quiz,vocab:quiz,vocab:quiz,outing:play', 'first trip of the day: four reviews and a game');
  eq(r.first.easy, true, 'opens with a familiar card'); yes(r.first.hard >= 2, 'the rest are the most-forgotten: ' + r.first.hard);
  eq(r.second, 'quiz,quiz,quiz,learn,play', 'second trip brings one new card'); eq(r.third, 'quiz,quiz,quiz,conj,play', 'the next one a verb-form question');
  eq(r.cards, 40, 'nothing changed until answered');
});

await test('reading is a climb: each text a little longer than the last one managed, long texts first in parts, a miss steps down', async () => {
  const exam = JSON.parse(fs.readFileSync(ROOT + 'exam.json', 'utf8')), practice = {}, put = (k, n, d, ok) => exam.read.filter(x => x.kind === k).slice(0, n).forEach(x => { practice[x.id] = { d: daysAgo(d), ok }; });
  put('short', 15, 40, true); put('medium', 2, 20, true); put('long', 4, 10, false);   // the learner's own history: four long texts too soon
  const p = await page({ cloud: false }, { version: 3, cards: {}, stats: {}, settings: {}, history: {}, newByDay: {}, triaged: {}, practice });
  await p.waitForFunction(() => EXAM.read.length);
  const r = await p.evaluate(() => { const out = { lv: readLevel(), bad: [] }; const sizes = []; let last = readLevel(), longs = [];
    for (let n = 0; n < 36; n++) { const x = readOrder(EXAM.read)[0], it = examItem(x), seen = !!appData.practice[x.id]; if (seen) break; const len = it.how ? Math.max(...readParts(x, it.how).map(q => readLen(q))) : readLen(x);
      if (len > readLevel() * 1.2 + 15) out.bad.push(x.id + ' ' + len + ' at ' + readLevel()); if (x.kind === 'long') longs.push(it.how || 'whole'); else sizes.push(len);
      appData.practice[x.id] = Object.assign({ d: addDays(today(), n - 40 + 40), ok: true, q: [2, 2] }, it.how ? { n: readParts(x, it.how).length } : {}); }
    out.sizes = sizes.join(); out.longs = longs.slice(0, 4).join(); out.top = readLevel();
    const miss = EXAM.read.find(x => x.kind === 'medium' && readLen(x) > 300); appData.practice = { [miss.id]: { d: today(), ok: false, q: [0, 2] } }; out.floor = readLevel(); appData.practice = {}; out.start = readLen(readOrder(EXAM.read)[0]); return out; });
  yes(r.lv >= 280 && r.lv <= 310, 'level from what went right: ' + r.lv); eq(r.bad.join(' / '), '', 'no jump'); eq(r.longs, 'steps,steps,halves,halves', 'long texts by paragraph, then in halves'); yes(r.top >= 320, 'it climbs: ' + r.top); yes(r.start < 140, 'a beginner starts low');
  const s = await p.evaluate(() => { const out = {}, q = x => document.querySelector(x), open = x => { session = { queue: [Object.assign(examItem(x)), { type: 'find', mode: 'play', n: 1 }], i: 0, revealed: false, done: 0, kind: 'study', type: 'all', path: true, leg: 1, missed: 0 }; openSheet(); return session.queue[0]; }; appData.practice = {};
    const x = EXAM.read.find(x => x.kind === 'long'), it = open(x), parts = readParts(x, 'steps'); out.all = parts.flatMap(p => p.qs).join() === x.questions.map((_, i) => i).join() && parts.map(p => p.text).join('\n') === x.text.split('\n').filter(l => l.trim()).join('\n');
    out.first = q('.passage').textContent.length < 260; let n = 0; while (!session.revealed && n++ < 20) { const at = readParts(x, 'steps')[it.step || 0].qs.find(i => it.answers[i] == null); if (at != null) q(`[data-eopt="${at}:${x.questions[at].answer}"]`).click(); else $('read-next').click(); }
    out.rec = JSON.stringify(appData.practice[x.id]); out.note = q('.climb').textContent.includes('part by part'); const packed = packItem(it), back = unpackItem(JSON.parse(JSON.stringify(packed))); out.kept = back.how === 'steps' && back.x === x;
    const m = EXAM.read.find(x => x.kind === 'medium'), im = open(m); $('read-parts').click(); out.parts = im.how; n = 0; while ($('read-next') && n++ < 9) $('read-next').click(); out.qs = document.querySelectorAll('[data-eopt]').length === m.questions.length * 4 && q('.passage').textContent.length > 260;
    session = null; $('sheet').hidden = $('answer-bar').hidden = true; return out; });
  yes(s.all, 'every paragraph and question once, in order'); yes(s.first, 'one paragraph at a time'); yes(/"q":\[4,4\],"n":[3-5]/.test(s.rec), 'recorded: ' + s.rec); yes(s.note && s.kept, 'and shown, and kept over a pause'); eq(s.parts, 'steps', 'any longer text can be cut'); yes(s.qs, 'then the questions with the whole text'); eq(p.errors.join(), '', 'browser errors');
  for (const x of exam.read.filter(x => x.kind === 'long')) yes(fs.readFileSync(ROOT + 'index.html', 'utf8').includes(x.id + ': ['), 'long text without its paragraph map: ' + x.id);
});

await test('the day has a clear goal: reviews done of a fixed target, trips left, and a stop signal once it is reached', async () => {
  const cards = {};
  vocab.filter(v => v.w.length > 1).slice(0, 400).forEach((v, i) => { cards['v:' + v.w] = { stability: 5, difficulty: 5, reps: 3, lapses: 0, lastReview: daysAgo(30), due: daysAgo(i % 20) }; });
  const p = await page({ cloud: false }, { version: 3, cards, stats: {}, settings: {}, history: {}, newByDay: {}, triaged: {} });
  const r = await p.evaluate(() => { const g0 = RailPath.dayGoal(); const home0 = document.querySelectorAll('.leg-dots i').length + ' ' + document.querySelector('.rail-start h1').textContent;
    const ks = Object.keys(appData.cards).slice(0, 8); ks.forEach(k => { schedule(k, 3); logReview(true); }); const g1 = RailPath.dayGoal();
    appData.history[today()] = g0.goal; Quest.load({ scenes: [], gl: {}, who: {} }); appData.quest.days[today()] = 3; render(); const g2 = RailPath.dayGoal();
    return { g0, g1, g2, home0, title: document.querySelector('.rail-start h1').textContent, cta: $('leg-start').textContent }; });
  yes(r.g0.goal >= 12 && r.g0.goal <= 48 && r.g0.goal % 4 === 0, 'a goal between 3 and 12 trips: ' + r.g0.goal);
  eq(r.g1.goal, r.g0.goal, 'the goal does not move as you review'); eq(r.g1.done, 8, 'reviews counted'); eq(r.g1.trips, Math.ceil((r.g0.goal - 8) / 4), 'trips left');
  eq(r.home0, '3 Session 1 of 3', 'three sessions shown on the home screen');
  eq(r.g2.reached, true, 'reached'); yes(r.title.includes('Today is done'), 'home says it is done: ' + r.title); yes(r.cta.includes('One more session'), 'more is optional: ' + r.cta);
});

await test('a trip ends with reading built on studied words, never a guess at a word you have not met', async () => {
  const cards = {};
  vocab.filter(v => v.w.length > 1).slice(0, 60).forEach(v => { cards['v:' + v.w] = { stability: 5, difficulty: 5, reps: 3, lapses: 0, lastReview: daysAgo(20), due: daysAgo(2) }; });
  const p = await page({ cloud: false }, { version: 3, cards, stats: {}, settings: {}, history: {}, newByDay: {}, triaged: {} });
  await p.waitForFunction(() => Object.keys(EXAMPLES).length > 100);
  const r = await p.evaluate(() => { const kinds = [], words = [];
    for (let i = 0; i < 12; i++) { NightState.current().trip = i; $('study-now').click(); const it = session.queue.at(-1), q = RailPath.getQuestion(it);
      kinds.push(it.kind); words.push(!!appData.cards['v:' + q.word]); if (q.id !== '@own') NightState.current().ids[q.id] = 1; session = null; }
    return { kinds: [...new Set(kinds)].sort().join(), allStudied: words.every(Boolean) }; });
  yes(!/case|picture/.test(r.kinds), 'no mystery clue or picture in a trip: ' + r.kinds); eq(r.allStudied, true, 'every question is about a studied word');
});

await test('stamp rally: stamps are collected at the end of a trip, kept for good, merged across devices, and paced about a week apart', async () => {
  const rally = JSON.parse(fs.readFileSync(ROOT + 'data/rally.json', 'utf8'));
  const city = rally.filter(s => s.tier === 'city').map(s => s.need);
  yes(city.slice(3).every((n, i) => n - city[i + 2] >= 200 && n - city[i + 2] <= 1500), 'city stamps are 200+ right answers apart: ' + city.join());
  yes(rally.every(s => fs.existsSync(ROOT + 'images/rally/' + s.id + '.jpg')) && fs.existsSync(ROOT + 'images/rally/map.jpg'), 'every stamp and the map have a picture');
  const p = await page({ cloud: false }, { version: 3, cards: {}, stats: { correctReviews: 3100, totalReviews: 4000 }, settings: {}, history: {}, newByDay: {}, triaged: {} });
  await p.waitForFunction(() => Rally.stamps.length > 0);
  const r = await p.evaluate(() => { const before = Object.keys(appData.rally).length, line = document.querySelector('#go-rally').textContent;
    const won = Rally.check().map(s => s.id).join(); appData.stats.correctReviews = 0; const again = Rally.check().length;
    mergeRemote({ cards: {}, meta: { rally: { kyoto: '2026-01-01', tokyo: '2025-01-01' } } });
    Rally.open(); const pins = document.querySelectorAll('.rally-pin').length, got = document.querySelectorAll('.rally-pin.got').length; $('rally-in').click();
    return { before, line, won, again, kept: Object.keys(appData.rally).sort().join(), tokyo: appData.rally.tokyo, pins, got, zoom: $('rally-canvas').className, next: Rally.next().s.tier }; });
  eq(r.before, 0, 'nothing handed out before a trip ends'); yes(/2 stamps waiting/.test(r.line), 'home says stamps are waiting: ' + r.line);
  eq(r.won, 'tokyo,yokohama', 'past work earns the first stamps'); eq(r.again, 0, 'not earned twice');
  eq(r.kept, 'kyoto,tokyo,yokohama', 'kept when the numbers drop, and merged with another device'); eq(r.tokyo, '2025-01-01', 'earliest date wins');
  eq(r.pins, rally.length, 'every place on the map'); eq(r.got, 3, 'earned ones lit'); eq(r.zoom, 'rally-canvas z1', 'zooms in');
});

await test('scenes, mysteries and postcards show hiragana over kanji you have not learned (故障 studied by sound is not left in bare kanji)', async () => {
  const ruby = JSON.parse(fs.readFileSync(ROOT + 'data/ruby.json', 'utf8'));
  const src = ['scenes', 'mysteries', 'postcards'].map(f => fs.readFileSync(ROOT + 'evening/' + f + '.js', 'utf8')).join('');
  const all = [...src.matchAll(/\bja:\s*'((?:[^'\\]|\\.)*)'/g)].map(m => m[1]).filter(t => /[\u4e00-\u9fff]/.test(t));
  eq(all.filter(t => !ruby[t]).join(' | '), '', 'sentences without readings (run tools/scene_ruby.py)');
  const cards = { '中': { stability: 40, difficulty: 5, reps: 5, lapses: 0, lastReview: daysAgo(3), due: daysAgo(-30) }, 'v:故障': { stability: 5, difficulty: 5, reps: 3, lapses: 0, lastReview: daysAgo(3), due: daysAgo(0) } };
  const p = await page({ cloud: false }, { version: 3, cards, stats: {}, settings: {}, history: {}, newByDay: {}, triaged: {} });
  await p.waitForFunction(() => Object.keys(RUBY).length > 100);
  const r = await p.evaluate(() => { const q = NIGHT_SCENES.find(s => s.word === '故障'); const h = jaHtml(q.ja);
    return { word: h.includes('<ruby>故障<rt>こしょう</rt></ruby>'), known: !/<ruby>中/.test(h) }; });
  eq(r.word, true, '故障 gets its reading'); eq(r.known, true, 'a kanji you know well stays bare');
});

await test('no headphones: one tap skips audio questions for 20 minutes, uncounted, then they come back', async () => {
  const p = await page({ cloud: false }, { version: 3, cards: { 'v:健康': { stability: 5, difficulty: 5, reps: 3, lapses: 0, lastReview: daysAgo(9), due: daysAgo(1) } }, stats: {}, settings: { audioReviews: true }, history: {}, newByDay: {}, triaged: {} });
  await p.waitForFunction(() => EXAM.qr.length > 0);
  const r = await p.evaluate(() => {
    window.said = []; speak = t => said.push(t);
    const listening = () => practiceItems(true).filter(isListening).length, before = listening();
    const word = { type: 'vocab', x: BY_WORD['健康'], mode: 'quiz', task: 'hear' };
    session = { queue: [...practiceItems(true), word], i: 0, revealed: false, done: 0, kind: 'study', type: 'all' };
    openSheet(); const shown = !!$('quiet-skip'); $('quiet-skip').click();
    const left = session.queue.map(it => isListening(it) ? 'LISTEN' : it.type + ':' + (it.task || '')).join();
    session.i = session.queue.length - 1; session.revealed = true; renderSession(); const auto = said.length;
    const practice = Object.keys(appData.practice).length; closeSheet();
    const quiet = { shown, left, auto, practice, now: listening(), reading: practiceItems(true).length, ear: canHear(BY_WORD['健康']), note: !!$('quiet-off'), min: Math.round((quietUntil - Date.now()) / 60000) };
    $('quiet-off').click(); const on = { listen: listening(), note: !!$('quiet-off') };
    setQuiet(20); quietUntil = Date.now() - 1; return { before, ...quiet, on, expired: listening() };
  });
  yes(r.before > 0 && r.shown, 'the button is on a listening question'); eq(r.left.includes('LISTEN') || r.left.includes('hear'), false, 'no audio left in the session: ' + r.left);
  eq(r.auto, 0, 'nothing plays by itself'); eq(r.practice, 0, 'skipped questions are not counted');
  eq(r.now, 0, 'new sessions have none'); yes(r.reading > 0, 'reading still offered'); eq(r.ear, false, 'no word by ear'); eq(r.note, true, 'home says so'); eq(r.min, 20, 'for 20 minutes');
  eq(r.on.listen, r.before, 'back on with a tap'); eq(r.on.note, false, 'note gone'); eq(r.expired, r.before, 'back on by itself');
  eq(p.errors.join(), '', 'browser errors');
});

await test('Today offers one session, one short trip and More on a small phone; the ungraded question is under More', async () => {
  const p = await page({cloud:false});
  await p.setViewportSize({width:320,height:568});
  const r = await p.evaluate(()=>{
    const visible = Array.from(document.querySelectorAll('button')).filter(b=>b.offsetWidth);
    return [visible.length, $('study-now').textContent.includes('Study now'), $('tabs').hidden,
      /exam|overdue|catch up|waiting|streak|days left/i.test($('app').innerText),
      document.documentElement.scrollWidth, $('leg-start').getBoundingClientRect().bottom <= innerHeight];
  });
  eq(r.join(),'4,true,true,false,320,true','simple landing page (start the session, short trip, More, the stamp line)');
  await p.click('#path-more'); await p.evaluate(() => document.querySelectorAll('.more-box').forEach(d => { d.open = true; }));
  await p.click('[data-evening="night"]');
  await p.click('[data-pick="0"]');
  await p.click('#night-close');
  eq(await p.evaluate(()=>appData.stats.totalReviews),0,'ungraded question');
  await p.click('#path-planner');
  yes(await p.isVisible('#go-practice'),'the exam planner is still available'); await p.click('.more-ways>summary'); yes(await p.isVisible('#go-all'), 'and everything due without the games, one tap away');
  await p.click('[data-view="today"]');
  yes(await p.isVisible('#study-now'),'back to the simple path');
  eq(p.errors.join(),'','browser errors');
});

await test('a large frozen exam queue never dictates the size or order of an everyday round', async () => {
  const p = await page({cloud:false});
  const result = await p.evaluate(()=>{
    const t = today(), selected = DECK.slice(0,220);
    for (const [i,k] of selected.entries()) {
      markKnown(k.kanji);
      Object.assign(appData.cards[k.kanji],{lastReview:addDays(t,-45),due:addDays(t,i===0?-36:-5),stability:3+i,reps:4});
    }
    const scene = NIGHT_SCENES[0];
    const key = 'v:'+scene.word;
    markKnown(key);
    Object.assign(appData.cards[key],{lastReview:addDays(t,-40),due:addDays(t,-5),stability:12,reps:4});
    appData.planDay = {date:t,rev:selected.slice(0,50).map(x=>x.kanji),due:50,t:timing()};
    const before = JSON.stringify(appData.planDay), old = JSON.stringify(appData.cards);
    $('study-now').click();
    const keys = session.queue.slice(0,-1).map(it=>keyOf(it.type,it.x));
    const shape = [session.queue.length, new Set(keys).size, keys[0]===selected.at(-1).kanji,
      keys.includes(key), keys.includes(selected[0].kanji), session.queue.at(-1).id===scene.id, JSON.stringify(appData.cards)===old];
    for (let i=0;i<4;i++) {
      $('a-reveal').click();
      if ($('answer-bar').querySelectorAll('[data-g]').length!==2) throw new Error('more than two grades');
      $('answer-bar').querySelector('[data-g="3"]').click();
    }
    const same = JSON.stringify(appData.cards);
    const out = session.queue.at(-1);
    document.querySelector('[data-outing="'+out.order.indexOf(0)+'"]').click();
    return [...shape,session.i,appData.history[t],appData.events.filter(e=>e.first).length,
      same===JSON.stringify(appData.cards),before===JSON.stringify(appData.planDay),!!$('s-finish'),NightState.current().ids[scene.id]];
  });
  eq(result.join(),'5,4,true,true,true,true,true,5,4,4,true,true,true,1','useful finite practice');
  eq(p.errors.join(),'','browser errors');
});

await test('two misses shorten a trip and never add retries or move an unseen review', async () => {
  const p = await page({cloud:false});
  const r = await p.evaluate(()=>{
    const d = today();
    for (const x of DECK.slice(0,10)) {
      markKnown(x.kanji);
      Object.assign(appData.cards[x.kanji],{lastReview:addDays(d,-8),due:d});
    }
    $('study-now').click();
    const untouched = session.queue.slice(2,4).map(it=>keyOf(it.type,it.x));
    for (let i=0;i<2;i++) { $('a-reveal').click(); $('answer-bar').querySelector('[data-g="1"]').click(); }
    const result = [session.queue.length,session.queue[session.i].type,appData.history[d],appData.events.every(e=>!e.retry),
      untouched.every(key=>appData.cards[key].due===d)];
    document.querySelector('[data-outing]').click();
    $('s-finish').click();
    return [...result,!!$('study-now'),!session,!parked,NightState.current().trip];
  });
  eq(r.join(),'3,outing,2,true,true,true,true,true,1','gentle stop');
  eq(p.errors.join(),'','browser errors');
});

await test('a new learner gets one lesson, its quiz and a game, with no stream of new cards', async () => {
  const p=await page({cloud:false});
  const r=await p.evaluate(()=>{
    $('study-now').click();
    const first=session.queue[0], key=keyOf(first.type,first.x);
    $('a-learned').click();
    const second=session.queue[session.i];
    $('a-reveal').click();
    $('answer-bar').querySelector('[data-g="3"]').click();
    const scene=session.queue[session.i].type;
    document.querySelector('[data-outing]').click();
    $('s-finish').click();
    $('study-now').click();
    return [first.mode,second.mode,key===keyOf(second.type,second.x),scene,appData.cards[key].reps,
      appData.cards[key].due===addDays(today(),1),journey().n,session.queue.some(it=>it.mode==='learn')];
  });
  eq(r.join(),'learn,quiz,true,outing,1,true,0,false','one new lesson');
  eq(p.errors.join(),'','browser errors');
});

await test('paused trip keeps the right clue and review position after reload', async () => {
  const p=await page({cloud:false});
  await p.evaluate(()=>{
    const d=today();
    for (const x of DECK.slice(0,8)) {
      markKnown(x.kanji);
      Object.assign(appData.cards[x.kanji],{lastReview:addDays(d,-8),due:d});
    }
    appData.night.days[addDays(d,-2)]={trip:1,ids:{'@case':1},story:0,answers:'0'};
    saveData();
  });
  await p.click('#study-now');
  await p.click('#a-reveal');
  await p.waitForTimeout(500);   // a tap within a moment of the reveal is ignored
  await p.click('[data-g="3"]');
  await p.click('#s-close');
  await p.reload();
  await p.click('#go-resume');
  const r=await p.evaluate(()=>{
    const shape = [session.path,session.i,session.queue.at(-1).index];
    for (let i=0;i<3;i++) { $('a-reveal').click(); grade(3); }
    const it = session.queue[session.i];
    document.querySelector('[data-outing="'+it.order.indexOf(0)+'"]').click();
    $('s-finish').click();
    $('study-now').click();
    const todayState=NightState.current();
    return [...shape,todayState.answers,todayState.trip,session.queue.at(-1).kind,appData.history[today()]];
  });
  // The last question is now a scene or a sentence built on studied words (mystery clues and pictures are under More).
  yes(/^true,1,,,2,(scene|example),4$/.test(r.join()),'saved game and progress: '+r.join());
  eq(p.errors.join(),'','browser errors');
});

await test('a paused planner stays separate from Study now and survives a trip reload', async () => {
  const p = await page({cloud:false});
  const keys = await p.evaluate(()=>{
    const d = today();
    for (const x of DECK.slice(0,40)) {
      markKnown(x.kanji);
      Object.assign(appData.cards[x.kanji],{lastReview:addDays(d,-8),due:d});
    }
    saveData();
    const rows = DECK.slice(0,25).map(x=>quizItem('kanji',x));
    runQueue(rows,[],'kanji');
    closeSheet();
    return rows.map(it=>it.x.kanji);
  });
  await p.click('#study-now');
  const r=await p.evaluate(keys=>[session.queue.length,session.held.queue.length,
    session.queue.some(it=>it.type==='kanji' && keys.includes(it.x.kanji))],keys);
  eq(r.join(),'5,25,false','separate queues');
  await p.reload();
  await p.waitForFunction(()=>session?.path);
  await p.evaluate(()=>{
    for(let i=0;i<2;i++){ $('a-reveal').click(); grade(1); }
    document.querySelector('[data-outing]').click();
    $('s-finish').click();
  });
  await p.click('#go-resume');
  eq(await p.evaluate(()=>session.queue.map(it=>it.x.kanji).join()),keys.join(),'original planner order');
  eq(p.errors.join(),'','browser errors');
});

await test('a second tab cannot grade the same trip card or give it another lapse', async () => {
  const p = await page({cloud:false});
  const key=await p.evaluate(()=>{
    const x=DECK[0];
    markKnown(x.kanji);
    Object.assign(appData.cards[x.kanji],{lastReview:addDays(today(),-4),due:today(),reps:5});
    saveData();
    $('study-now').click(); $('a-reveal').click();
    return x.kanji;
  });
  const q=await p.context().newPage();
  await q.addInitScript(()=>addEventListener('storage',e=>e.stopImmediatePropagation(),true));
  await q.goto(URL_);
  await q.waitForSelector('[data-g="1"]');
  await p.click('[data-g="3"]');
  await q.click('[data-g="1"]');
  const r=await q.evaluate(key=>[session.queue[session.i].type,appData.cards[key].reps,appData.cards[key].lapses,
    appData.events.filter(e=>e.first && e.key===key).length],key);
  eq(r.join(),'outing,6,0,1','first grade survives');
  eq(p.errors.join(),'','browser errors');
});

await test('marking the first lesson known also caps introductions after reload', async () => {
  const p=await page({cloud:false});
  await p.click('#study-now');
  await p.click('#a-known');
  await p.click('[data-outing="0"]');
  await p.click('#s-finish');
  await p.reload();
  await p.click('#study-now');
  eq(await p.evaluate(()=>session.queue.some(it=>it.mode==='learn')),false,'no second lesson');
  eq(p.errors.join(),'','browser errors');
});

// ---------- daily sessions: games and story (evening/games.js) ----------
const legCards = () => {
  const cards = {};
  vocab.filter(v => v.w.length > 1).slice(0, 120).forEach((v, i) => { cards['v:' + v.w] = { stability: 5 + i % 40, difficulty: 5, reps: 3, lapses: i % 9 === 0 ? 5 : 0, lastReview: daysAgo(20), due: daysAgo(1 + i % 12) }; });
  grammar.filter(g => g.order).slice(0, 6).forEach(g => { cards['g:' + g.id] = { stability: 9, difficulty: 5, reps: 3, lapses: 0, lastReview: daysAgo(20), due: daysAgo(2) }; });
  kanji.cards.slice(0, 30).forEach(k => { cards[k.kanji] = { stability: 12, difficulty: 5, reps: 3, lapses: 0, lastReview: daysAgo(20), due: daysAgo(3) }; });
  return cards;
};
const legPage = async (extra = {}) => { const p = await page({ cloud: false }, Object.assign({ version: 3, cards: legCards(), stats: { totalReviews: 500, correctReviews: 400 }, settings: { story: 'train' }, history: {}, newByDay: {}, triaged: {} }, extra));
  await p.waitForFunction(() => Quest.story && EXAM.qr.length); return p; };
// Plays the session on screen to its end, like a learner who gets some right and some wrong.
const playLeg = p => p.evaluate(async () => { const q = s => document.querySelector(s); let n = 0;
  for (let step = 0; step < 500 && session && session.queue[session.i]; step++) { const it = session.queue[session.i], good = ++n % 4 !== 0;
    if (it.type === 'match' && it.ok.length < it.keys.length) { const i = it.left.find(i => !it.ok.includes(i)), w = it.right.find(j => j !== i && !it.ok.includes(j)); q(`[data-tile="l${i}"]`).click(); q(`[data-tile="r${good || w == null ? i : w}"]`).click(); continue; }
    if (it.type === 'boss' && it.q?.opts && it.chosen == null && !it.closed) { q(`[data-boss="${it.q.opts.findIndex(o => (o === it.q.right) === good)}"]`).click(); continue; }
    if (q('#boss-show')) { q('#boss-show').click(); continue; } if (q('#boss-hit')) { q(good ? '#boss-hit' : '#boss-miss').click(); continue; }
    if (q('[data-check]')) { (q(`[data-check="${good ? 0 : 1}"]:not(:disabled)`) || q('[data-check="0"]')).click(); continue; }
    if (it.type === 'story' && q('[data-source]')) { q('[data-source]').click(); continue; } if (q('#case-back')) { q('#case-back').click(); continue; } if (q('[data-hunt]')) { const o = Quest.team.scenes.find(x => x.id === it.id).look.of.find(x => x.id === it.src), h = q(`[data-hunt="${o.key}"]`); (h.querySelector(':scope > button') || h).click(); continue; }
    if (it.type === 'story' && q('[data-path]')) { q('[data-path="1"]').click(); continue; }
    if (it.task === 'order' && !session.revealed) { q('[data-chunk]').click(); continue; }
    if (q('#show-choices')) { q('#show-choices').click(); continue; } if (it.task === 'fill' && !session.revealed) { q(`[data-opt="${it.f.choices.findIndex((_, i) => (i === it.f.answer) === good)}"]`).click(); continue; }
    if (it.type === 'exam' && !session.revealed) { const qi = it.x.questions ? it.x.questions.findIndex((_, i) => it.answers[i] == null) : 0; q(`[data-eopt^="${qi}:"]`).click(); continue; }
    if (it.type === 'conj' && !session.revealed) { (q('#conj-got') || q('[data-copt]')).click(); continue; }
    if (it.type === 'looks' && q('[data-look]')) { q(`[data-look="${it.qs[it.i].o.findIndex(c => (c === it.qs[it.i].k) === good)}"]`).click(); continue; }
    if (it.type === 'mix' && q('[data-which]:not(:disabled)')) { q(`[data-which="${good ? it.q[it.i][0] : 1 - it.q[it.i][0]}"]`).click(); continue; }
    const b = ['#looks-next', '#mix-go', '#mix-next', '#story-prep', '#find-open', '#game-next', '#boss-next', '#story-next', '#a-reveal', '#a-learned', '#e-next', '#had-it', '#a-continue', good ? '[data-g="3"]' : '[data-g="1"]'].map(q).find(Boolean);
    if (!b) throw new Error('nothing to tap on ' + it.type); b.click(); } $('proud-done')?.click(); });

await test('a full session only adds to progress: no card lost, none reviewed twice in a day, counts match, story and session saved', async () => {
  const p = await legPage();
  const before = await p.evaluate(() => JSON.parse(JSON.stringify(appData.cards)));
  await p.click('#leg-start');
  const kinds = await p.evaluate(() => session.queue.map(it => it.type));
  for (const k of ['match', 'boss', 'story', 'conj', 'exam', 'grammar', 'vocab']) yes(kinds.includes(k), k + ' in the session');
  eq(kinds.at(-1), 'story', 'the story comes last');
  await playLeg(p);
  const r = await p.evaluate(b => ({ lost: Object.keys(b).filter(k => !appData.cards[k]).length, bad: Object.keys(b).filter(k => ![0, 1].includes(appData.cards[k].reps - b[k].reps)),
    added: Object.keys(appData.cards).reduce((a, k) => a + (appData.cards[k].reps || 0) - (b[k]?.reps || 0), 0), total: appData.stats.totalReviews, hist: appData.history[today()], future: Object.keys(b).every(k => appData.cards[k].reps === b[k].reps || appData.cards[k].due > today()),
    end: !!$('leg-again'), days: appData.quest.days[today()], read: Object.keys(appData.quest.read), saved: JSON.parse(localStorage.getItem('kanji_srs_data')).quest }), before);
  eq(r.lost, 0, 'cards lost'); eq(r.bad.join(), '', 'cards reviewed more than once'); eq(r.total - 500, r.added, 'total reviews'); eq(r.hist, r.added, "today's count"); yes(r.added >= 20, 'a real session: ' + r.added);
  yes(r.future, 'reviewed cards are due later'); yes(r.end, 'an end screen'); eq(r.days, 1, 'one session counted'); eq(r.read.join(), 's01', 'one scene read'); eq(r.saved.days[ymd(new Date())], 1, 'saved on the device'); eq(r.saved.picks.s01[0], 1, 'the choice is saved');
  await p.reload(); await p.waitForFunction(() => Quest.story && document.querySelector('.leg-dots'));
  eq(await p.evaluate(() => document.querySelectorAll('.leg-dots i.done').length + ' ' + $('leg-start').textContent.trim().slice(0, 15)), '1 Start session 2', 'home after a reload');
  eq(p.errors.join(), '', 'browser errors');
});

await test('speed match: right the first time counts once and comes back sooner than a recall; a mixed-up word is asked again instead', async () => {
  const p = await legPage();
  const r = await p.evaluate(() => { const ks = Object.keys(appData.cards).filter(k => k.startsWith('v:')).slice(0, 5), gone = ks[4];
    appData.cards[gone].lastReview = today(); appData.cards[gone].due = addDays(today(), 9);   // answered on another device meanwhile
    const plain = JSON.parse(JSON.stringify(appData.cards[ks[0]])); const c0 = JSON.parse(JSON.stringify(appData.cards));
    session = { queue: [{ type: 'match', mode: 'play', by: 'm', keys: ks, left: [0, 1, 2, 3, 4], right: [4, 3, 2, 1, 0], ok: [], miss: [], ms: 0 }, { type: 'story', mode: 'play', at: 0 }], i: 0, revealed: false, done: 0, kind: 'study', type: 'all', path: true, leg: 1, missed: 0 }; openSheet();
    const tap = (a, b) => { document.querySelector(`[data-tile="l${a}"]`).click(); document.querySelector(`[data-tile="r${b}"]`).click(); };
    tap(1, 2); tap(1, 1); tap(0, 0); tap(2, 2); tap(3, 3); tap(4, 4);
    const reps = ks.map(k => appData.cards[k].reps - c0[k].reps).join(), gap = daysBetween(today(), appData.cards[ks[0]].due), lapses = appData.cards[ks[1]].lapses - c0[ks[1]].lapses;
    const due9 = appData.cards[gone].due === addDays(today(), 9); $('game-next').click(); $('a-reveal'); const nextKey = keyOf('vocab', session.queue.find((q, j) => j >= session.i && q.x).x);
    appData.cards['v:__t'] = plain; schedule('v:__t', 3); const recallGap = daysBetween(today(), appData.cards['v:__t'].due); delete appData.cards['v:__t'];
    return { reps, gap, recallGap, lapses, due9, asked: nextKey === ks[1], total: appData.stats.totalReviews }; });
  eq(r.reps, '1,0,1,1,0', 'reviews per word (mixed up: none yet; already done today: none)'); yes(r.gap < r.recallGap && r.gap >= 1, `sooner than a recall: ${r.gap} < ${r.recallGap}`);
  eq(r.lapses, 0, 'a wrong tap alone is no lapse'); yes(r.due9, 'a word answered elsewhere keeps its date'); yes(r.asked, 'the mixed-up word is asked from memory'); eq(r.total, 503, 'three reviews counted');
  eq(p.errors.join(), '', 'browser errors');
});

await test('boss fight: you remember before you see any answer; a miss is won back by choosing, which never counts', async () => {
  const p = await legPage();
  const r = await p.evaluate(() => { const q = s => document.querySelector(s), all = Object.keys(appData.cards).filter(k => k.startsWith('v:') && vform(BY_WORD[k.slice(2)]) === 'kanji'), out = {};
    const fight = (boss, ks) => { session = { queue: [{ type: 'boss', mode: 'play', boss, keys: ks.slice(), hp: ks.length, max: ks.length, hearts: 5, miss: [], again: [] }, { type: 'story', mode: 'play', at: 0 }], i: 0, revealed: false, done: 0, kind: 'study', type: 'all', path: true, leg: 1, missed: 0 }; openSheet(); return session.queue[0]; };
    const reps = ks => ks.map(k => appData.cards[k].reps - c0[k].reps).join(), c0 = JSON.parse(JSON.stringify(appData.cards));
    // Sumimaru: the word, no choices. One missed, one half known, two hit.
    const a = all.slice(10, 14), it = fight(1, a), cal0 = appData.calib[today()]?.n || 0; out.noChoices = !q('[data-boss]') && !q('#boss-hit') && !!q('#boss-show'); out.leak = q('#sheet').textContent.includes(BY_WORD[a[0].slice(2)].r);
    $('boss-show').click(); $('boss-miss').click(); $('boss-show').click(); $('boss-reading').click(); $('boss-show').click(); $('boss-hit').click(); $('boss-show').click(); $('boss-hit').click();
    out.reps = reps(a); out.lapses = a.map(k => appData.cards[k].lapses - c0[k].lapses).join(); out.focus = appData.cards[a[1]].focus; out.hp = it.hp; out.hearts = it.hearts; out.choose = document.querySelectorAll('[data-boss]').length; out.cal = (appData.calib[today()]?.n || 0) - cal0;
    const mine = new Set(Object.keys(appData.cards).filter(k => k.startsWith('v:')).map(k => Quest.short(BY_WORD[k.slice(2)]))); out.unknown = it.q.by === 'm' ? it.q.opts.filter(o => !mine.has(o)).length : 0;
    for (let i = 0; i < 4 && !it.closed; i++) { q(`[data-boss="${it.q.opts.indexOf(it.q.right)}"]`).click(); $('boss-next').click(); } out.won = it.closed && it.hp === 0; out.after = reps(a); const gap = daysBetween(today(), appData.cards[a[2]].due);
    // Kasajii: meaning first. Not finding the Japanese is no lapse; saying it counts.
    const b = all.slice(14, 16), k = fight(2, b); out.turned = q('.boss-ask').textContent === Quest.short(BY_WORD[b[0].slice(2)]) && !q('#sheet').textContent.includes(b[0].slice(2)); $('boss-show').click(); $('boss-miss').click(); $('boss-show').click(); $('boss-hit').click(); out.say = reps(b) + ' ' + (appData.cards[b[0]].lapses - c0[b[0]].lapses);
    // The picture before the answer: the word returns to you, but it counts as a miss.
    const h = all.find(x => appData.cards[x].lapses >= 3 && !b.includes(x) && !a.includes(x) && RailPath.pictureFor({ type: 'vocab', x: BY_WORD[x.slice(2)] })); if (h) { fight(1, [h]); $('boss-pic').click(); out.pic = !!q('.rail-hook img') && !q('.rail-hook .story'); $('boss-show').click(); $('boss-hit').click(); const y = appData.cards[h]; out.hinted = [y.lapses - c0[h].lapses, y.reps - c0[h].reps, daysBetween(today(), y.due), y.stability === c0[h].stability].join(' '); } else out.pic = 'none';
    // A bad day: hearts run out, the fight goes on.
    const l = all.slice(20, 24), f = fight(1, l); f.hearts = 1; for (let i = 0; i < 4; i++) { $('boss-show').click(); $('boss-miss').click(); } out.lost = [f.miss.length, f.hearts, !f.closed && document.querySelectorAll('[data-boss]').length === 4].join(' '); for (let i = 0; i < 9 && !f.closed; i++) { q(`[data-boss="${f.q.opts.indexOf(f.q.right)}"]`).click(); $('boss-next').click(); } out.lost += ' ' + (f.closed && f.hp === 0);
    session = null; const plain = JSON.parse(JSON.stringify(c0[a[2]])); appData.cards['v:__t'] = plain; schedule('v:__t', 3); out.same = Math.abs(daysBetween(today(), appData.cards['v:__t'].due) - gap) <= Math.ceil(gap * 0.15) + 1; delete appData.cards['v:__t']; return out; });
  yes(r.noChoices && !r.leak, 'only the word is shown at first'); eq(r.reps, '1,1,1,1', 'each word reviewed once'); eq(r.lapses, '1,1,0,0', 'a miss is a miss, half known too'); eq(r.focus, 'meaningOnly', 'the half you did not know is asked next'); eq(r.hp, 2, 'two won'); eq(r.hearts, 3, 'two hearts lost');
  eq(r.choose, 4, 'missed words come back with choices'); eq(r.unknown, 0, 'choices from words you studied'); yes(r.won, 'won in the end'); eq(r.after, r.reps, 'winning back is practice only'); eq(r.cal, 4, 'recall teaches the scheduler'); yes(r.same, 'a remembered word gets a full recall interval');
  yes(r.turned, 'Kasajii shows the meaning only'); eq(r.say, '0,1 0', 'not finding the Japanese is no lapse'); yes(r.pic === true || r.pic === 'none', 'the hint is the picture alone'); if (r.pic === true) eq(r.hinted, '0 0 1 true', 'remembered with the picture: no lapse, no review, back tomorrow, just as strong');
  eq(r.lost, '4 0 true true', 'with no hearts left every word is still asked and can be won back');
  eq(p.errors.join(), '', 'browser errors');
});

await test('picking answers never settles a hard word: not on the boards, not in the calibration, and the first boss passes come back within days', async () => {
  const day = daysAgo(0), cards = legCards(), hard = Object.keys(cards).filter(k => k.startsWith('v:')).slice(20, 23);
  hard.forEach((k, i) => Object.assign(cards[k], { lapses: i < 2 ? 7 : 1, lastReview: day, due: daysAgo(-22), reps: 9 }));
  const events = hard.map((key, i) => ({ id: 'e' + i, key, day, at: Date.now() - 1000 * i, task: 'meaningOnly', skill: 'meaning', mode: 'choice', grade: 3, correct: true, elapsed: 5, pred: .8, first: true, practice: false, retry: false, repair: false, hint: false, ms: 900, rt: 900 }));
  const p = await legPage({ cards, events, eventStart: 0 });
  const r = await p.evaluate(([hard, day]) => { const gap = k => daysBetween(day, appData.cards[k].due), first = hard.map(gap), again = easeGamePasses(appData), boards = []; const pool = RailPath.duePool();
    for (let i = 0; i < 12; i++) for (const it of Quest.build(pool, i)) if (it.type === 'match') boards.push(...it.keys);
    const k = Object.keys(appData.cards).find(k => k.startsWith('v:') && Quest.canGrade(k)), cal = () => appData.calib[today()]?.n || 0, n0 = cal(); schedule(k, 3, { type: 'vocab', x: BY_WORD[k.slice(2)], task: 'meaningOnly', game: true, opts: [1] }, null);
    return { first, again, hard: boards.filter(k => appData.cards[k].lapses >= 3).length, n: boards.length, cal: cal() - n0 }; }, [hard, day]);
  yes(r.first[0] >= 2 && r.first[0] <= 4 && r.first[1] >= 2 && r.first[1] <= 4, 'hard words return within days: ' + r.first); eq(r.first[2], 22, 'an easy one keeps its date'); eq(r.again, 0, 'done once'); yes(r.n > 20, 'boards built'); eq(r.hard, 0, 'no word missed 3+ times on a board'); eq(r.cal, 0, 'a picked answer stays out of the calibration');
});

await test('words before a scene are learned by picture and story, one a page, then from memory; they come back as cards first and grade nothing', async () => {
  const p = await legPage();
  const r = await p.evaluate(() => { const q = s => document.querySelector(s), out = {}, c0 = JSON.stringify(appData.cards); appData.quest.got.d01 = today();
    const open = () => { session = { queue: [{ type: 'story', mode: 'play', at: 0, id: 'd01' }], i: 0, revealed: false, done: 0, kind: 'study', type: 'all', path: true, scene: true }; openSheet(); };
    open(); const ws = session.queue[0].meet.ws; out.n = ws.length; out.pages = [];
    for (let i = 0; i < ws.length; i++) { out.pages.push([document.querySelectorAll('.meet .card-img').length, !!q('.meet .story').textContent.trim(), q('.meet .word-head').textContent.includes(BY_WORD[ws[i]].r)]); $('meet-next').click(); }
    out.hidden = !q('.meet .card-img') && !q('.meet .keyword') && !q('.meet .story'); $('meet-show').click(); out.shown = !!q('.meet .card-img'); $('meet-miss').click();
    session = unpackSession(JSON.parse(JSON.stringify(packSession(session)))); renderSession(); out.left = session.queue[0].meet.q.length;
    for (let i = 0; i < ws.length; i++) { $('meet-show').click(); $('meet-hit').click(); }
    out.scene = !!q('.story-scene') && !q('.meet'); out.met = ws.every(w => appData.quest.met[w]); out.first = [...Quest.storyWords().keys()].slice(0, ws.length).sort().join() === ws.slice().sort().join();
    out.joined = Object.keys(Quest.merge({ met: { a: '2027-01-02' } }, { met: { a: '2027-01-01', b: '2027-01-02' } }).met).length; out.same = JSON.stringify(appData.cards) === c0;
    open(); out.again = (session.queue[0].meet?.ws || []).some(w => ws.includes(w)); return out; });
  yes(r.n >= 1 && r.n <= 3, 'three words at most: ' + r.n); yes(r.pages.every(x => x[0] === 1 && x[1] && x[2]), 'one picture, its story and the reading: ' + JSON.stringify(r.pages)); yes(r.hidden, 'asked without help'); yes(r.shown, 'then shown with its picture');
  eq(r.left, r.n, 'a missed word is asked again, also after a reload'); yes(r.scene, 'then the scene'); yes(r.met && r.first, 'they are the next new cards'); eq(r.joined, 2, 'joined across devices'); yes(r.same, 'no card is touched'); yes(!r.again, 'not taught twice');
});

await test('story: words to meet first, one question answered from the Japanese, a secret title, and an easy session after a break', async () => {
  const p = await legPage();
  const r = await p.evaluate(() => { const q = s => document.querySelector(s), out = {}; appData.quest.got.s01 = today(); render(); $('scene-start').click();
    if ($('story-prep')) { out.meet = session.queue[session.i].meet.ws.length; $('story-prep').click(); } for (let i = 0; i < 9 && !q('[data-check]'); i++) $('story-next').click();
    const see = e => e.checkVisibility(); out.hidden = ![...document.querySelectorAll('.en-btn, .line-en')].some(see); q('[data-check="1"]').click(); out.stay = !!q('[data-check="1"]:disabled') && !q('[data-path]'); q('[data-check="0"]').click(); out.on = !!q('[data-path]'); out.saved = appData.quest.check.s01[0]; closeSheet(); parked = null;
    appData.quest.read.s01 = today(); render(); out.title = q('.quest-art').textContent.includes('？？？') && !q('.quest-art').textContent.includes('三番線');
    appData.history = { [addDays(today(), -9)]: 40 }; appData.quest.days = { [addDays(today(), -9)]: 1 }; render(); out.home = q('.rail-start').textContent + $('leg-start').textContent; $('leg-start').click(); out.kinds = session.queue.map(i => i.type).join(); out.n = session.queue.length; return out; });
  yes(r.meet === undefined || (r.meet >= 1 && r.meet <= 3), 'up to three words before reading'); yes(r.hidden, 'no English while the question is open'); yes(r.stay, 'a wrong answer sends you back to the text'); yes(r.on, 'the right one opens the choice'); eq(r.saved, 0, 'and it remembers the first try'); yes(r.title, 'the next title is not given away');
  yes(/Welcome back/.test(r.home) && /Your words are safe/.test(r.home) && /Ease back in/.test(r.home), r.home); yes(!r.kinds.includes('boss') && r.kinds.endsWith('find,story') && r.n <= 7, 'short, no boss, the scene is there: ' + r.kinds);
  const story = JSON.parse(fs.readFileSync(ROOT + 'data/story.json', 'utf8')), g = story.scenes.filter(s => s.guess), long = g.filter(s => s.guess[1][0].length === Math.max(...s.guess[1].map(x => x.length))).length;
  yes(long <= g.length / 3, 'the true guess is not the longest: ' + long); eq(story.scenes.filter(s => s.check?.[1].length !== 3).length, 0, 'every scene has its question');
});

// ---------- the data team (data/team.json) ----------
const teamPage = extra => legPage(Object.assign({ settings: {} }, extra));
await test('data team: two clues a scene, found by reading; some answers need a clue; decisions move the meters and change later scenes', async () => {
  const p = await teamPage({ quest: { got: { s01: daysAgo(1) }, read: { s01: daysAgo(1) }, picks: { s01: [1, 5] } } });
  const r = await p.evaluate(() => { const q = s => document.querySelector(s), out = { next: Quest.upcoming().id, home: q('.quest-art').textContent, old: appData.quest.read.s01 && appData.quest.picks.s01[0] };
    const play = (id, srcs, pick) => { const s = Quest.team.scenes.find(x => x.id === id); appData.quest.got[id] = today(); session = { queue: [{ type: 'story', mode: 'play', at: 0 }], i: 0, revealed: false, done: 0, kind: 'study', type: 'all', path: true, scene: true }; openSheet();
      $('story-prep')?.click(); for (let i = 0; i < 9 && !q('[data-source]'); i++) $('story-next').click();
      const res = { sources: document.querySelectorAll('[data-source]').length };
      for (const k of srcs) { const o = s.look.of.find(x => x.id === k); q(`[data-source="${k}"]`).click(); res.back = !!$('case-back'); const wrong = [...document.querySelectorAll('[data-hunt]')].find(e => e.dataset.hunt !== String(o.key)); (wrong.querySelector(':scope > button') || wrong).click(); res.stay = !$('case-back') && !!q('.miss'); const hit = q(`[data-hunt="${o.key}"]`); (hit.querySelector(':scope > button') || hit).click(); res.found = !!q('.hit'); $('case-back').click(); }
      res.locked = document.querySelectorAll('.locked').length; res.answers = document.querySelectorAll('[data-path]').length; res.third = document.querySelectorAll('[data-source]').length; if (pick != null) { q(`[data-path="${pick}"]`).click(); for (let i = 0; i < 14 && $('story-next'); i++) $('story-next').click(); } res.read = appData.quest.read[id]; res.meters = ['trust', 'team', 'money'].map(Quest.meter).join(); closeSheet(); parked = null; return res; };
    out.a = play('d01', ['a', 'b'], 2); out.b = play('d02', ['b', 'c'], 1); out.saved = JSON.parse(localStorage.getItem('kanji_srs_data')).quest.looks.d01[0].join();
    const text = () => Quest.script(Quest.team.scenes.find(s => s.id === 'd07')).filter(Array.isArray).map(l => l[1]).join(''); appData.quest.picks.d05 = [1, 9]; out.mina = text().includes('今日は、みんな一緒'); appData.quest.picks.d05 = [2, 9]; out.gone = text().includes('空いたままだ');
    const S = x => JSON.stringify(x, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v), a = { looks: { d01: [['a'], 5] }, picks: { d01: [2, 7] } }, b = { looks: { d01: [['a', 'b'], 9], x: 3 } }; out.merge = S(Quest.merge(a, b)) === S(Quest.merge(b, a)) && Quest.merge(a, b).looks.d01[0].join() === 'a,b' && Quest.merge(a, b).picks.d01[0] === 2;
    for (const s of Quest.team.scenes) appData.quest.read[s.id] = today(); out.after = Quest.upcoming().id; appData.settings.story = 'train'; for (const s of Quest.team.scenes) { delete appData.quest.read[s.id]; delete appData.quest.got[s.id]; } out.train = Quest.upcoming().id; return out; });
  eq(r.next, 'd01', 'the new story is next'); eq(r.old, 1, 'the train story keeps its place'); yes(/Monday/.test(r.home) && /What goes wrong/.test(r.home), r.home);
  eq(r.a.sources, 3, 'three places to look'); eq(r.a.back, false, 'no way on before the clue is found'); eq(r.a.stay, true, 'a wrong line: read again'); eq(r.a.found, true, 'the right one counts'); eq(r.a.third, 0, 'only two of them');
  eq(r.a.locked + '/' + r.a.answers, '0/3', 'with the clue every answer is open'); eq(r.b.locked + '/' + r.b.answers, '1/2', 'without it one stays shut'); eq(r.a.meters, '5,6,5', 'a good decision'); eq(r.b.meters, '4,6,3', 'a bad one'); eq(r.saved, 'a,b', 'what you checked is saved'); yes(r.a.read && r.b.read, 'scenes count as read');
  yes(r.mina && r.gone, 'an earlier decision changes the last scene'); yes(r.merge, 'devices merge in any order'); eq(r.after, 's02', 'after the week the train goes on'); eq(r.train, 's02', 'and you can switch back any time'); eq(p.errors.join(), '', 'browser errors');
});
await test('clues: every word can be tapped where it stands, SQL too; tapping a word never answers; the ○ does, and every clue explains itself', async () => {
  const p = await teamPage(); await p.setViewportSize({ width: 390, height: 760 });
  const r = await p.evaluate(() => { const q = s => document.querySelector(s), all = s => [...document.querySelectorAll(s)], out = { bad: [] }, pop = () => $('gl-pop').hidden ? '' : $('gl-pop').textContent;
    for (const s of Quest.team.scenes) for (const o of s.look.of) { appData.quest.picks = {}; appData.quest.looks = {}; appData.quest.got[s.id] = today();
      session = { queue: [{ type: 'story', mode: 'play', at: 0, id: s.id, prep: true }, { type: 'find', mode: 'play', n: 1 }], i: 0, revealed: false, done: 0, kind: 'study', type: 'all', path: true, scene: true }; openSheet(); for (let k = 0; k < 12 && !q('[data-source]'); k++) $('story-next').click();
      const tile = q(`[data-source="${o.id}"]`).closest('.pickable'), w0 = tile.querySelector('[data-gl]'); if (w0) { w0.click(); if (!pop() || !q('[data-source]')) out.bad.push(s.id + o.id + ' a word opened the source'); } tile.click();
      const id = s.id + o.id, words = all('.source [data-gl], .source-title [data-gl]'); if (!words.length) out.bad.push(id + ' no words to tap');
      for (const w of words.slice(0, 12)) { w.click(); if (!pop() || session.queue[0].bad != null || session.queue[0].hit) out.bad.push(id + ' ' + w.textContent); }
      if (o.kind === 'chart' && new Set(all('.cbar i').map(b => Math.round(b.getBoundingClientRect().bottom))).size > 1) out.bad.push(id + ' bars not on one line');
      if (q('.source').scrollWidth > q('.source').clientWidth + 1) out.bad.push(id + ' too wide'); const pick = q(`[data-hunt="${o.key}"]`); (pick.matches('button') ? pick : pick.querySelector('.pick')).click(); if (!session.queue[0].hit) out.bad.push(id + ' the circle did not answer');
      if (o.note && (!o.why || !q('.why') || all('.proof').length !== 1)) out.bad.push(id + ' not explained'); if (/undefined/.test(q('.rail-card').textContent)) out.bad.push(id + ' undefined');
      if (o.kind === 'sql') { const f = all('.sqlk').find(b => /FROM/.test(b.textContent)); f.click(); out.from = pop(); out.sound = !!q('#gl-pop [data-say]'); } }
    return out; });
  eq(r.bad.join('\n'), '', 'clue screens'); yes(/from this table/.test(r.from), r.from); eq(r.sound, false, 'FROM has nothing to say in Japanese'); eq(p.errors.join(), '', 'browser errors');
});
await test('data team story file: every scene can be solved, every Japanese text has readings, true guesses are not the longest', async () => {
  const t = JSON.parse(fs.readFileSync(ROOT + 'data/team.json', 'utf8')), idx = JSON.parse(fs.readFileSync(ROOT + 'speech/index.json', 'utf8')), bad = [], kan = /[一-鿿]/;
  for (const s of t.scenes) {
    if (!fs.existsSync(ROOT + `images/story/${s.id}.jpg`)) bad.push(s.id + ' picture');
    if (s.look.of.length !== 3 || s.look.n !== 2) bad.push(s.id + ' sources');
    const open = s.choices.filter(c => !c.need), good = c => Object.values(c.fx).reduce((a, b) => a + b, 0);
    if (open.length < 2 || !open.some(c => good(c) >= 0)) bad.push(s.id + ' has no fair answer without the clue'); if (s.choices.some(c => c.need && !s.look.of.some(o => o.id === c.need))) bad.push(s.id + ' clue');
    for (const o of s.look.of) { const n = { chart: o.bars, table: o.col ? o.cols : o.rows, sql: o.code, mail: o.lines, talk: o.lines }[o.kind].length; if (!(o.key === 'axis' ? o.axis : o.key >= 0 && o.key < n)) bad.push(s.id + o.id + ' key'); }
    const lines = [...s.lines, ...s.end, ...s.choices.flatMap(c => c.lines), ...s.look.of.flatMap(o => [...(o.lines || []), ...(o.note ? [['n', ...o.note]] : [])])];
    for (const l of lines) { if (!idx[l[1]]) bad.push('no voice: ' + l[1]); if (!l[2]) bad.push('no English: ' + l[1]); let rest = l[1]; for (const w of [...(t.gl[l[1]] || [])].reverse()) rest = rest.slice(0, w[0]) + rest.slice(w[0] + w[1]); if (kan.test(rest)) bad.push(`no reading for ${rest.match(/[一-鿿]+/)[0]} in ${l[1]}`); }
  }
  eq(bad.join('\n'), '', 'problems'); const g = t.scenes.filter(s => s.guess[1][0].length === Math.max(...s.guess[1].map(x => x.length))).length; yes(g <= t.scenes.length / 3, 'true guess the longest: ' + g);
});
await test('hard match: confusable words, six live answers to the last pair, no second right answer, wrong pairs cost time and name the mix-up', async () => {
  const cards = {}; vocab.filter(v => ['n4', 'n3'].includes(v.jl) && /[一-鿿]/.test(v.w)).slice(0, 420).forEach((v, i) => { cards['v:' + v.w] = { stability: 5 + i % 40, difficulty: 5, reps: 3, lapses: 0, lastReview: daysAgo(20), due: daysAgo(1 + i % 12) }; (v.k || []).forEach(k => { cards[k] ||= { stability: 60, difficulty: 5, reps: 6, lapses: 0, lastReview: daysAgo(3), due: daysAgo(-40) }; }); });
  const p = await legPage({ cards }); await p.waitForFunction(() => Quest.fits({ w: '会議', m: 'x', r: 'a' }, { w: '会合', m: 'y', r: 'b' }, 'm') === false, null, { timeout: 8000 });
  const r = await p.evaluate(() => { const q = s => document.querySelector(s), out = { boards: 0, twice: [], live: new Set(), stuck: 0, seen: new Set(), n5: 0, near: 0, rand: 0 }, W = k => BY_WORD[k.slice(2)];
    for (let n = 0; n < 6; n++) for (const by of ['m', 's']) {
      const b = Quest.hardBoard(shuffle(RailPath.duePool()), by); if (!b) continue; out.boards++; const it = b.it, ws = it.keys.map(W); out.n5 = Math.max(out.n5, ws.filter(v => v.jl === 'n5').length); it.keys.forEach(k => out.seen.add(k));
      ws.forEach((v, i) => ws.slice(i + 1).forEach(o => { if (!Quest.fits(v, o, by)) out.twice.push(v.w + o.w); out.near += Quest.alike(v, o, by) / 28; })); const any = shuffle(RailPath.duePool().filter(x => x.type === 'vocab')).slice(0, 8).map(x => x.x); any.forEach((v, i) => any.slice(i + 1).forEach(o => { out.rand += Quest.alike(v, o, by) / 28; }));
      session = { queue: [it, { type: 'story', mode: 'play', at: 0 }], i: 0, revealed: false, done: 0, kind: 'study', type: 'all', path: true, leg: 1, missed: 0 }; openSheet();
      for (let k = 0; k < 8; k++) { const w = it.left.find(i => !it.ok.includes(i)); if (!it.right.includes(w)) { out.stuck++; break; } const texts = it.right.map(j => Quest.answerText(it, j)); out.live.add(new Set(texts).size); const right = Quest.answerText(it, w);
        for (const j of it.right) if (j >= it.keys.length && it.decoys[j - it.keys.length].k && !Quest.fits(W(it.keys[w]), W(it.decoys[j - it.keys.length].k), by)) out.twice.push(W(it.keys[w]).w + texts);
        if (k === 3 && n === 0) { const j = it.right.find(x => x !== w), ms = it.ms; q(`[data-tile="l${w}"]`).click(); q(`[data-tile="r${j}"]`).click(); out.fine = it.ms - ms >= 2000; out.mix = !!it.mix[w] && it.miss.includes(w); }
        const L = it.left.slice(), R = it.right.slice(); q(`[data-tile="l${w}"]`).click(); q(`[data-tile="r${w}"]`).click();
        const newL = it.left.find((x, i) => x !== L[i]), newR = it.right.filter((x, i) => x !== R[i]); if (newL != null) { out.came = (out.came || 0) + 1; if (newR.includes(newL) || !R.includes(newL)) out.gift = (out.gift || 0) + 1; if (newR[0] >= it.keys.length) out.fake = (out.fake || 0) + 1; } }
      out.done = it.ok.length; out.named = by === 'm' && n === 0 ? q('.match-list .mixed')?.textContent.includes('not') : out.named; clearInterval(0); session = null; }
    return { ...out, live: [...out.live].join(), seen: out.seen.size, twice: out.twice.slice(0, 5).join(), best: Object.keys(appData.quest.best).join() }; });
  eq(r.boards, 12, 'boards built'); eq(r.stuck, 0, 'every word on show has its answer'); eq(r.live, '6', 'six different answers, always'); eq(r.twice, '', 'two answers that would both fit'); yes(r.n5 <= 2, 'very basic words: ' + r.n5); yes(r.seen >= 40, 'boards vary: ' + r.seen + ' words');
  yes(r.near > r.rand * 1.6, `closer than words picked at random: ${r.near.toFixed(0)} against ${r.rand.toFixed(0)}`); eq(r.done, 8, 'eight pairs'); eq(r.came, 60, 'words that came in'); eq(r.gift, undefined, 'a new word and its own answer never arrive together'); yes(r.fake > 5 && r.fake < 50, 'the new answer is sometimes real, sometimes made up: ' + r.fake); yes(r.fine && r.mix && r.named, 'a wrong pair costs two seconds and is named at the end'); yes(!/^m$|^r$|,m$|,r$/.test(r.best), 'records of their own: ' + r.best); eq(p.errors.join(), '', 'browser errors');
});
await test('no board can be won by sounds alone: the second one goes from the sound to the meaning, in hiragana', async () => {
  const p = await legPage(); const r = await p.evaluate(() => { const boards = Quest.build(RailPath.duePool()).filter(it => it.type === 'match').map(it => it.by).join(), ks = Object.keys(appData.cards).filter(k => BY_WORD[k.slice(2)] && BY_WORD[k.slice(2)].r !== k.slice(2)).slice(0, 5), q = s => document.querySelector(s);
    session = { queue: [{ type: 'match', mode: 'play', by: 's', keys: ks, left: [0, 1, 2, 3, 4], right: [4, 3, 2, 1, 0], ok: [], miss: [], ms: 0 }, { type: 'find', mode: 'play', n: 1 }], i: 0, revealed: false, done: 0, kind: 'study', type: 'all', path: true, leg: 1, missed: 0 }; openSheet();
    const v = BY_WORD[ks[0].slice(2)], l = q('[data-tile="l0"]').textContent, x = q('[data-tile="r0"]').textContent; return { boards, l: l === v.r, x: x !== v.r && /[a-z]/.test(x), h: q('.rail-card h2').textContent }; });
  eq(r.boards, 'm,s', 'kanji to meaning, then sound to meaning'); yes(r.l && r.x, 'hiragana on the left, the meaning on the right'); yes(/sound to its meaning/.test(r.h), r.h); eq(p.errors.join(), '', 'browser errors');
});
await test('a word that shares its kanji\'s picture shows the whole story, on every answer, known words too', async () => {
  const p = await legPage(); const r = await p.evaluate(() => { const bad = VOCAB.filter(v => v.ki && BY_KANJI[v.ki]).filter(v => { const d = document.createElement('div'); d.innerHTML = vocabBackHtml(v); const a = d.textContent.replace(/\s+/g, ' '); d.innerHTML = storyHtml(BY_KANJI[v.ki].story); return !a.includes(d.textContent.replace(/\s+/g, ' ')); }).map(v => v.w);
    appData.cards['v:図る'] = { stability: 90, difficulty: 3, reps: 9, lapses: 0, lastReview: daysAgo(3), due: daysAgo(0) }; function daysAgo(n) { return addDays(today(), -n); } return { bad: bad.slice(0, 5).join(), known: RailPath.hookFor({ type: 'vocab', x: BY_WORD['図る'] }) }; });
  eq(r.bad, '', 'words with only part of the story'); yes(/Zookeeper/.test(r.known) && /Hacker/.test(r.known) && /<img/.test(r.known), 'the whole story and picture under a well-known word');
});
await test('stories start in Japanese; EN shows and hides the English of one phrase, which stays open while you read on', async () => {
  const p = await teamPage();
  const r = await p.evaluate(() => { const q = s => document.querySelector(s), all = s => [...document.querySelectorAll(s)], en = () => all('.line-en').filter(e => e.checkVisibility()).length, out = {};
    appData.quest.got.d01 = today(); session = { queue: [{ type: 'story', mode: 'play', at: 0 }, { type: 'find', mode: 'play', n: 1 }], i: 0, revealed: false, done: 0, kind: 'study', type: 'all', path: true, scene: true }; openSheet(); $('story-prep')?.click(); $('story-next').click(); $('story-next').click();
    out.start = en(); const y = $('sheet').scrollTop; all('.lines .en-btn')[1].click(); out.one = en() + ',' + all('.lines .line')[1].querySelector('.line-en').checkVisibility(); out.still = $('sheet').scrollTop === y; $('story-next').click(); out.kept = en(); all('.lines .en-btn')[1].click(); out.off = en();
    while ($('story-next')) $('story-next').click(); out.board = en() + '/' + all('.sources .en-btn').length; all('.sources .en-btn')[0].click(); out.tile = en() + ',' + !!q('[data-source]'); q('[data-source="b"]').click(); out.hunt = en() + all('.en-btn').filter(e => e.checkVisibility()).length; q('[data-hunt="1"]>button').click(); out.found = all('.hunt-lines .en-btn').filter(e => e.checkVisibility()).length;
    session.i = 1; renderSession(); $('find-open').click(); out.chat = en(); q('.chat-log .en-btn').click(); out.chatOn = en(); closeSheet(); parked = null; $('modal').hidden = true; return out; });
  eq(r.start, 0, 'no English at first'); eq(r.one, '1,true', 'only that phrase'); eq(r.still, true, 'the page stays put'); eq(r.kept, 1, 'it stays open on the next line'); eq(r.off, 0, 'and closes again'); eq(r.board, '0/3', 'the sources too'); eq(r.tile, '1,true', 'EN on a source doesn\'t choose it'); eq(r.hunt, 0, 'none while you look for the clue'); eq(r.found, 3, 'each line once it is found'); eq(r.chat, 0, 'the chat in Japanese'); eq(r.chatOn, 1, 'one message at a time'); eq(p.errors.join(), '', 'browser errors');
});
await test('a tapped word\'s box opens beside the word, also on screens with no button at the bottom', async () => {
  const p = await teamPage(); await p.setViewportSize({ width: 390, height: 617 });
  const r = await p.evaluate(() => { const q = s => document.querySelector(s), out = [], check = name => { const words = [...document.querySelectorAll('#sheet [data-gl]')].filter(w => { const b = w.getBoundingClientRect(); return b.top > 0 && b.bottom < popFloor(); });
      for (const w of words) { w.click(); const b = w.getBoundingClientRect(), m = $('gl-pop').getBoundingClientRect(), gap = Math.max(m.top - b.bottom, b.top - m.bottom); if (gap < 0 || gap > 12 || m.top < 0 || m.bottom > innerHeight) out.push(`${name}: ${w.textContent} gap ${Math.round(gap)}`); } $('gl-pop').hidden = true; return words.length; };
    appData.quest.got.d02 = appData.quest.read.d01 = today(); session = { queue: [{ type: 'story', mode: 'play', at: 0 }], i: 0, revealed: false, done: 0, kind: 'study', type: 'all', path: true, scene: true }; openSheet(); $('story-prep')?.click(); $('story-next').click();
    let n = check('with a button'); while ($('story-next')) $('story-next').click(); q('[data-source="b"]').click(); const bare = !$('answer-bar').offsetHeight; n += check('no button'); $('sheet').scrollTop = 220; n += check('scrolled'); return { out: out.slice(0, 6).join('; '), n, bare }; });
  eq(r.bare, true, 'the screen under test has no button'); yes(r.n > 12, 'words tapped: ' + r.n); eq(r.out, '', 'boxes away from their word'); eq(p.errors.join(), '', 'browser errors');
});
await test('one page, one thing: at most one picture and two answers once you have answered, and nothing longer than two screens', async () => {
  const p = await teamPage(); await p.setViewportSize({ width: 390, height: 664 });
  const r = await p.evaluate(() => { const q = s => document.querySelector(s), out = [], V = w => BY_WORD[w], due = t => RailPath.duePool().find(x => x.type === t && (t !== 'grammar' || x.x.order)).x, free = (d, k) => d.find(x => !appData.cards[k(x)]);
    const use = f => useItem(CONJ_USE.find(u => u[2] === f)), pages = { word: () => RailPath.practiceCard('vocab', due('vocab')), kanji: () => RailPath.practiceCard('kanji', due('kanji')), fill: () => RailPath.practiceCard('grammar', due('grammar')), order: () => Object.assign(grammarQuiz(due('grammar'), 'order'), { gate: true }),
      'new word': () => ({ type: 'vocab', x: free(VOCAB.filter(v => v.img), v => 'v:' + v.w), mode: 'learn' }), 'new kanji': () => ({ type: 'kanji', x: free(DECK, k => k.kanji), mode: 'learn' }), 'new grammar': () => ({ type: 'grammar', x: free(GRAMMAR, g => 'g:' + g.id), mode: 'learn' }),
      boss: () => ({ type: 'boss', mode: 'play', boss: 1, keys: Object.keys(appData.cards).filter(k => k.startsWith('v:')).slice(0, 4), hp: 4, max: 4, hearts: 5, miss: [], again: [] }), dialogue: () => examItem(EXAM.dlg[3]), reply: () => examItem(EXAM.qr[3]), text: () => examItem(EXAM.read.find(x => x.questions.length === 1 && x.text.length < 160)) };
    for (const f of CONJ_NEW) { pages['use ' + f] = () => use(f); pages['make ' + f] = () => conjItem(V('書く'), f, 'make'); pages['teach ' + f] = () => Object.assign(conjItem(V('書く'), f, 'make'), { teach: 'form' }); }
    let n = 0; for (const [name, make] of Object.entries(pages)) for (const good of [true, false]) { session = { queue: [make(), { type: 'find', mode: 'play', n: 1 }], i: 0, revealed: false, done: 0, kind: 'study', type: 'all', path: true, leg: 1, missed: 0 }; openSheet(); const it = session.queue[0];
      if (it.type === 'find') { out.push(name + ' was skipped'); continue; }
      if (it.type === 'boss') $('boss-show').click(); else if (it.mode === 'learn' || it.teach) { /* shown as it is */ } else if (it.type === 'conj') q(`[data-copt="${it.x.opts.findIndex((_, i) => (i === it.x.answer) === good)}"]`).click();
      else if (it.type === 'exam') { const a = it.x.questions ? it.x.questions[0].answer : it.x.answer; q(`[data-eopt="0:${good ? a : (a + 1) % 3}"]`).click(); } else if (it.task === 'fill') { $('show-choices').click(); q(`[data-opt="${it.f.choices.findIndex((_, i) => (i === it.f.answer) === good)}"]`).click(); }
      else if (it.task === 'order') { while (!session.revealed) { const want = it.order.picked.filter(Boolean).length, j = good ? it.order.pool.findIndex(x => x.i === want) : 0; q(`[data-chunk="${j}"]`).click(); } } else $('a-reveal').click();
      const see = e => e.checkVisibility(), img = [...document.querySelectorAll('.rail-card img')].filter(e => see(e) && !e.closest('.line')).length, opts = it.mode === 'learn' || it.teach ? 0 : [...document.querySelectorAll('.rail-card .opt')].filter(see).length, h = $('sheet').scrollHeight / innerHeight; n++;
      if (img > 1 || opts > 2 || h > 2.05) out.push(`${name} ${good}: ${img} pictures, ${opts} answers, ${h.toFixed(1)} screens`); }
    session = null; return { out, n }; });
  eq(r.out.join('\n'), '', 'crowded pages'); yes(r.n >= 60, 'pages looked at: ' + r.n); eq(p.errors.join(), '', 'browser errors');
});
await test('the word you keep missing ends the session with its card: one picture, story and reading, on a page of its own; words in result lists open their card', async () => {
  const p = await teamPage(); await p.setViewportSize({ width: 390, height: 664 });
  const r = await p.evaluate(() => { const q = s => document.querySelector(s), out = { bad: [] }, c0 = JSON.stringify(appData.cards), see = e => e.checkVisibility();
    const end = key => { session = { queue: [], i: 0, revealed: false, done: 5, kind: 'study', type: 'all', path: true, leg: 1, missed: 0, history: [], proud: { key, n: 7 } }; openSheet(); };
    const keys = [...Object.keys(appData.cards).filter(k => k.startsWith('v:')).slice(0, 12), ...Object.keys(appData.cards).filter(k => BY_KANJI[k]).slice(0, 4), ...Object.keys(appData.cards).filter(k => k.startsWith('g:')).slice(0, 4)];
    for (const k of keys) { end(k); const img = [...document.querySelectorAll('.rail-card img')].filter(see).length, x = BY_WORD[k.slice(2)];
      if (!/Missed 7 times/.test(q('.rail-card .eyebrow').textContent) || img > 1 || !q('.lesson .keyword') || q('.rail-card .leg-dots') || (x && ((x.mn || x.ki) && !q('.lesson .story') || !q('.lesson').textContent.includes(x.r)))) out.bad.push(k); }
    $('proud-done').click(); out.day = !!q('.rail-card .leg-dots') && !$('proud-done') && !/undefined/.test($('sheet').textContent);
    const w = keys[0], list = it => { session = { queue: [it, { type: 'find', mode: 'play', n: 1 }], i: 0, revealed: false, done: 0, kind: 'study', type: 'all', path: true, leg: 1, missed: 0 }; openSheet(); q('[data-v]').click(); const ok = !$('modal').hidden && $('modal').textContent.includes(BY_WORD[w.slice(2)].r); $('modal').hidden = true; return ok; };
    out.match = list({ type: 'match', mode: 'play', by: 'm', keys: [w], ok: [0], miss: [0], left: [], right: [], ms: 9000 }); out.boss = list({ type: 'boss', mode: 'play', boss: 1, keys: [], hp: 1, max: 4, hearts: 4, miss: [w], again: [], closed: true });
    out.same = JSON.stringify(appData.cards) === c0;
    const ks = Object.keys(appData.cards).filter(k => k.startsWith('v:') && BY_WORD[k.slice(2)].img).slice(0, 2); session = { queue: [{ type: 'boss', mode: 'play', boss: 1, keys: ks, hp: 2, max: 2, hearts: 5, miss: [], again: [] }, { type: 'find', mode: 'play', n: 1 }], i: 0, revealed: false, done: 0, kind: 'study', type: 'all', path: true, leg: 1, missed: 0 }; openSheet();
    for (let i = 0; i < 2; i++) { $('boss-show').click(); $('boss-miss').click(); } out.asked = !q('.rail-card .card-img') && !!q('[data-boss]'); const i = session.queue[0].q.opts.findIndex(o => o !== session.queue[0].q.right); q(`[data-boss="${i}"]`).click();
    out.back = [document.querySelectorAll('.rail-card img').length, document.querySelectorAll('.boss-opts .tile').length, !!q('.rail-card .story')].join(); return out; });
  yes(r.asked, 'winning a word back is asked without its picture'); eq(r.back, '1,2,true', 'and answered with its picture and story, your answer and the right one');
  eq(r.bad.join(), '', 'shown without its card'); yes(r.day, 'then the day'); yes(r.match && r.boss, 'a word in a result list opens its card: ' + r.match + r.boss); yes(r.same, 'no card changes'); eq(p.errors.join(), '', 'browser errors');
});
await test('two words you mix up (作る, 使う) come back side by side in a session: a wrong pick is asked again, one picture, nothing graded, growing gaps', async () => {
  const p = await teamPage(); await p.setViewportSize({ width: 390, height: 664 });
  const r = await p.evaluate(() => { const q = s => document.querySelector(s), out = { bad: [] }, card = () => ({ stability: 30, difficulty: 5, reps: 3, lapses: 0, lastReview: addDays(today(), -9), due: addDays(today(), 20) });
    for (const k of ['v:作る', 'v:使う', '作', '使']) appData.cards[k] ||= card(); appData.confusions = { [pairKey('未', '末')]: { due: today(), ok: 0, n: 1 } }; for (const k of '未末') appData.cards[k] ||= card();
    const c0 = JSON.stringify(appData.cards), pairs = Quest.mixPairs(); out.first = pairs[0]; out.kanji = pairs.includes(pairKey('未', '末')); out.inSession = Quest.build(RailPath.duePool()).filter(it => it.type === 'mix').map(it => it.pair).join();
    const play = (pair, slip) => { session = { queue: [Quest.mixItem(pair), { type: 'find', mode: 'play', n: 1 }], i: 0, revealed: false, done: 0, kind: 'study', type: 'all', path: true, leg: 1, missed: 0 }; openSheet(); $('mix-go')?.click(); let n = 0;
      while (session.queue[session.i]?.type === 'mix' && n < 12) { const it = session.queue[0], at = it.q[it.i][0]; if (q('.rail-card .mix-right') || q('.rail-card img')) out.bad.push('answer shown early'); q(`[data-which="${slip && !n ? 1 - at : at}"]`).click();
        session = unpackSession(JSON.parse(JSON.stringify(packSession(session)))); renderSession(); const img = [...document.querySelectorAll('.rail-card img')].filter(e => e.checkVisibility()).length; if (img > 1 || $('sheet').scrollHeight / innerHeight > 2.05 || /undefined/.test(q('.rail-card').textContent)) out.bad.push(pair + ' ' + img); $('mix-next').click(); n++; } return n; };
    out.slip = play(out.first, true); out.after = appData.quest.mix[out.first].join(); appData.quest.mix[out.first][2] = addDays(today(), -1); out.back = Quest.mixPairs().includes(out.first); out.clean = play(out.first); out.rec = appData.quest.mix[out.first].slice(0, 2).join(); out.rest = Quest.mixPairs().includes(out.first);
    for (const k of Quest.mixPairs()) play(k); { session = { queue: [Quest.mixItem(out.first), { type: 'find', mode: 'play', n: 1 }], i: 0, revealed: false, done: 0, kind: 'study', type: 'all', path: true, leg: 1, missed: 0 }; openSheet(); out.most = 0; while (session.queue[session.i].type === 'mix' && out.most < 50) { const it = session.queue[0]; q(`[data-which="${1 - it.q[it.i][0]}"]`).click(); $('mix-next').click(); out.most++; } } session = null; $('modal').hidden = true; Quest.showPair(out.first); out.card = [document.querySelectorAll('#modal img').length, [...document.querySelectorAll('#modal mark')].map(m => m.textContent).join('')].join(); $('modal').hidden = true; out.same = JSON.stringify(appData.cards) === c0; out.join = Quest.merge({ mix: { a: [1, 1, '2027-01-02'] } }, { mix: { a: [3, 0, '2027-01-01'] } }).mix.a.join();
    out.read = RailPath.readings(BY_KANJI['作']); out.day = today(); return out; });
  eq(r.first, '作る|使う', 'the pair you named comes first'); yes(r.kanji, 'kanji you picked wrongly come back too'); eq(r.inSession, '作る|使う', 'one pair a session'); eq(r.most, 10, 'it ends, even if every answer is wrong'); eq(r.card, '1,くかくか', 'one card, one picture, the sound that differs marked'); eq(r.slip, 7, 'a wrong pick is asked again'); eq(r.after, '1,0,' + r.day, 'and starts the gaps over'); yes(r.back, 'back the next day');
  eq(r.clean, 6, 'sentence, sound and kanji for each'); eq(r.rec, '2,1', 'a clean round counts'); yes(!r.rest, 'then it rests'); eq(r.bad.join(), '', 'one thing a page'); yes(r.same, 'no card is graded'); eq(r.join, '3,0,2027-01-01', 'joined across devices'); eq(r.read, 'サク · サ · つく（る）', 'readings as you say them'); eq(p.errors.join(), '', 'browser errors');
});
await test('look-alikes in a session: ten quick questions among four studied kanji, a wrong pick shows the two side by side and brings the pair back, nothing graded', async () => {
  const p = await teamPage(); await p.setViewportSize({ width: 390, height: 664 });
  const r = await p.evaluate(() => { const q = s => document.querySelector(s), out = { bad: [] }, card = () => ({ stability: 30, difficulty: 5, reps: 3, lapses: 1, lastReview: addDays(today(), -9), due: addDays(today(), 20) });
    for (const g of LOOK.slice(0, 20)) for (const c of g.kanji) if (BY_KANJI[c]) appData.cards[c] ||= card(); appData.confusions = {};
    const c0 = Object.entries(appData.cards).filter(([k]) => !k.startsWith('p:')).map(x => JSON.stringify(x)).join();
    for (let t = 0; t < 20; t++) { const it = Quest.looksItem(); if (it.qs.length !== 10) out.bad.push('questions ' + it.qs.length); it.qs.forEach((x, i) => { if (new Set(x.o).size !== 4 || !x.o.includes(x.k) || x.o.some(c => !appData.cards[c]) || x.w?.[0].includes(x.k) || (i && it.qs[i - 1].g === x.g)) out.bad.push(x.k + x.o.join('')); }); }
    session = { queue: [Quest.looksItem(), { type: 'find', mode: 'play', n: 1 }], i: 0, revealed: false, done: 0, kind: 'study', type: 'all', path: true, leg: 1, missed: 0 }; openSheet(); const it0 = session.queue[0], first = it0.qs[0], wrong = first.o.findIndex(c => c !== first.k), pair = pairKey(first.k, first.o[wrong]), tiles = [];
    q(`[data-look="${wrong}"]`).click(); out.two = [document.querySelectorAll('.look-row').length, !!q('[data-look]'), $('sheet').scrollHeight <= innerHeight * 1.3].join(); session = unpackSession(JSON.parse(JSON.stringify(packSession(session)))); renderSession(); out.kept = document.querySelectorAll('.look-row').length; $('looks-next').click();
    for (let i = 0; i < 9; i++) { const it = session.queue[0], x = it.qs[it.i]; tiles.push(Math.round(q('.look-tiles').getBoundingClientRect().top)); q(`[data-look="${x.o.indexOf(x.k)}"]`).click(); }
    out.still = new Set(tiles).size; out.end = /9 of 10/.test(q('.rail-card').textContent); out.back = Quest.mixPairs().includes(pair); out.fam = appData.quest.fam[first.g].join(); out.best = appData.quest.best.looks ?? null; $('game-next').click(); out.on = session.queue[session.i].type;
    out.same = Object.entries(appData.cards).filter(([k]) => !k.startsWith('p:')).map(x => JSON.stringify(x)).join() === c0; out.rest = !Quest.looksItem()?.qs.some(x => x.g === first.g); out.join = Quest.merge({ fam: { a: [1, 1, '2027-01-02'] } }, { fam: { a: [2, 2, '2027-01-02'] } }).fam.a.join(); out.day = today();
    out.turn = [0, 1].map(n => { for (const r of Object.values(appData.quest.fam)) r[2] = addDays(today(), n - 1); for (const v of VOCAB) if (v.nc?.ask) delete appData.cards['v:' + v.w]; return Quest.tellApart()?.type; }).join(); return out; });
  eq(r.bad.slice(0, 5).join(), '', 'four studied choices, no family twice in a row'); eq(r.two, '2,false,true', 'a wrong pick shows the two and nothing else'); eq(r.kept, 2, 'also after a reload'); eq(r.still, 1, 'the tiles never move'); yes(r.end, 'the result'); yes(r.back, 'the pair comes back'); eq(r.fam, '1,0,' + r.day, 'its family too'); eq(r.best, null, 'a record needs a clean round');
  eq(r.on, 'find', 'the session goes on'); yes(r.same, 'no card is graded'); yes(r.rest, 'a family rests until its day'); eq(r.join, '2,2,2027-01-02', 'joined across devices'); eq(r.turn, 'looks,mix', 'look-alikes once a day, then the other pairs'); eq(p.errors.join(), '', 'browser errors');
});
await test('no function is defined twice: the second would silently replace the first', async () => {
  const twice = [];
  for (const [f, re] of [['evening/games.js', /^  (?:async )?function (\w+)/gm], ['evening/path.js', /^  (?:async )?function (\w+)/gm], ['index.html', /^(?:async )?function (\w+)/gm]]) {
    const names = [...fs.readFileSync(ROOT + f, 'utf8').matchAll(re)].map(m => m[1]); twice.push(...names.filter((x, i) => names.indexOf(x) !== i).map(x => f + ' ' + x)); }
  eq(twice.join(), '', 'defined twice');
});
await test('a boss gives back one message of the deleted chat; More shows the next reward, one surprise and the rest folded away', async () => {
  const p = await teamPage();
  const r = await p.evaluate(() => { const q = s => document.querySelector(s), out = {}; session = { queue: [{ type: 'find', mode: 'play', n: 2 }, { type: 'story', mode: 'play', at: 0 }], i: 0, revealed: false, done: 0, kind: 'study', type: 'all', path: true, scene: true }; openSheet(); $('find-open').click();
    out.got = Object.keys(appData.quest.found).filter(k => k.startsWith('log')).length; out.gone = document.querySelectorAll('.msg.gone').length; closeSheet(); parked = null; view = 'more'; render();
    out.seen = [...document.querySelectorAll('#app button, #app summary')].filter(b => b.offsetWidth && b.checkVisibility()).length; out.ids = ['go-rally', 'go-story', 'go-chat', 'go-surprise', 'set-exam', 'dl-json', 'b-copy', 'path-planner', 'go-conj'].filter(id => !$(id)).join(); $('more-settings').open = true; return out; });
  eq(r.got, 2, 'two messages after a fight without a miss'); eq(r.gone, 6, 'the others stay deleted'); yes(r.seen <= 8, 'things to tap on More: ' + r.seen); eq(r.ids, '', 'nothing was lost from More');
  const s = await p.evaluate(async () => { await new Promise(r => setTimeout(r, 60)); render(); const keep = $('more-settings').open, seen = new Set(); for (let i = 0; i < 12; i++) { view = 'more'; render(); $('go-surprise').click(); seen.add(session ? (session.queue[0].type === 'conj' ? 'verbs' : 'round') : 'night'); if (session) { closeSheet(); parked = null; } else { $('night-close')?.click(); $('night-dialog').close?.(); } } return { keep, n: seen.size }; });
  yes(s.keep, 'an open box stays open when a setting redraws the page'); yes(s.n >= 2, 'surprises differ: ' + s.n); eq(p.errors.join(), '', 'browser errors');
});

await test('basic words sorted as not known are taught, with furigana before their kanji, and an own hook is kept beside the old one', async () => {
  const basics = vocab.filter(v => v.jl === 'n5' && v.f === 'kanji' && (v.k || []).length && v.p > 1200).slice(0, 30), triaged = Object.fromEntries(basics.map(v => ['v:' + v.w, 'unknown']));
  const cards = legCards(); basics.forEach(v => { delete cards['v:' + v.w]; v.k.forEach(k => delete cards[k]); });
  const p = await legPage({ cards, triaged });
  const r = await p.evaluate(ws => { const q = s => document.querySelector(s), pool = newQueueOf('vocab', 60).map(v => v.w), taught = Quest.lessons(5, 0).map(it => it.type === 'vocab' ? it.x.w : it.type), v = BY_WORD[ws[0]], before = vform(v) + ' ' + /<rt/.test(soundFront(v)); v.k.forEach(k => { appData.cards[k] = { stability: 5, difficulty: 5, reps: 2, lapses: 0, lastReview: today(), due: addDays(today(), 3) }; });
    const after = vform(v); const key = Object.keys(appData.cards).find(k => k.startsWith('v:') && appData.cards[k].lapses >= 5), mn = BY_WORD[key.slice(2)].mn; const html = Quest.ownHook(key, appData.cards[key]); document.body.insertAdjacentHTML('beforeend', `<div id="hh">${html}</div>`); q('#hh [data-hook]').click(); $('own-hook').value = 'My cat <b>sings</b>'; $('hook-save').click();
    return { pool: pool.filter(w => ws.includes(w)).length, taught: taught.filter(w => ws.includes(w)).length, n: taught.length, before, after, own: Quest.ownHook(key, appData.cards[key]).includes('My cat &lt;b&gt;sings'), saved: JSON.parse(localStorage.getItem('kanji_srs_data')).quest.hooks[key][0], old: BY_WORD[key.slice(2)].mn === mn, pace: Quest.pace() }; }, basics.map(v => v.w));
  yes(r.pool >= 10, 'in the queue of new words: ' + r.pool); yes(r.taught >= 1 && r.n === 5, `one of five new cards: ${r.taught}/${r.n}`); eq(r.before, 'mixed true', 'furigana until its kanji are known'); eq(r.after, 'kanji', 'then plain kanji'); yes(r.own && r.old, 'own hook shown, safely, and the old one kept'); eq(r.saved, 'My cat <b>sings</b>', 'saved');
  yes(/3 sessions a day, you will have started the most useful N3 words by \d/.test(r.pace), r.pace); eq(p.errors.join(), '', 'browser errors');
});

await test('every memory picture was drawn from the hook its card shows', async () => {
  const { execSync } = createRequire(import.meta.url)('child_process'); const out = execSync('python3 tools/hook_pictures.py', { cwd: ROOT }).toString();
  yes(/^0 pictures/.test(out), out.slice(0, 300) + ' (redraw it, or --accept if it still fits)');
});

await test('sessions and story merge across devices without losing either, and data from before them loads unchanged', async () => {
  const p = await legPage();
  const r = await p.evaluate(keys => { const a = { days: { '2026-12-01': 2, bad: 4 }, got: { s01: '2026-12-02' }, read: { s01: '2026-12-02' }, picks: { s01: [1, 200], s02: [5, 1] }, best: { m: 9000 }, won: 3 }, b = { days: { '2026-12-01': 1, '2026-12-03': 1 }, got: { s01: '2026-12-01', s02: '2026-12-03' }, read: {}, picks: { s01: [0, 100] }, best: { m: 7000, r: 5000 }, won: 1 };
    const S = x => JSON.stringify(x, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v), m = Quest.merge(a, b);
    const n = Object.keys(appData.cards).filter(k => keys.includes(k)).length; appData.quest = m; mergeRemote({ cards: {}, meta: { stats: {}, settings: {} } });
    return { m, same: S(m) === S(Quest.merge(b, a)), twice: S(m) === S(Quest.merge(m, a, b)), kept: S(appData.quest) === S(m), body: S(syncBodies().meta.quest) === S(m), n, junk: S(Quest.merge(null, 3, { days: 5, picks: { x: 1 } })) === S(Quest.blank()) }; }, Object.keys(legCards()));
  eq(r.n, Object.keys(legCards()).length, 'cards from data saved before sessions existed');
  eq(JSON.stringify(r.m.days), JSON.stringify({ '2026-12-01': 2, '2026-12-03': 1 }), 'days'); eq(r.m.picks.s01[0], 0, 'the first choice made wins'); yes(!r.m.picks.s02, 'nonsense dropped'); eq(r.m.read.s01, '2026-12-02', 'read scenes kept'); eq(r.m.best.m, 7000, 'best time'); eq(r.m.won, 3, 'wins');
  yes(r.same, 'same result in either order'); yes(r.twice, 'merging again changes nothing'); yes(r.kept, 'an account copy without sessions erases nothing'); yes(r.body, 'sent to the account'); yes(r.junk, 'broken data is ignored');
});

await test('a session paused in a match, a boss fight or the story resumes at the same point after a reload', async () => {
  const p = await legPage(); await p.click('#leg-start');
  const state = () => p.evaluate(() => { const s = session || parked, it = s.queue[s.i]; return JSON.stringify([it.type, s.i, s.queue.length, it.ok, it.miss, it.keys, it.hp, it.hearts, it.q?.opts, it.at, s.leg, appData.stats.totalReviews]); });
  const reopen = async () => { const a = await state(); await p.reload(); await p.waitForFunction(() => Quest.story && EXAM.qr.length && (session || parked)); const b = await state(); eq(b, a, 'after the reload'); await p.evaluate(() => { if (!session) $('go-resume').click(); }); };
  await p.evaluate(() => { const i = session.queue[0].left[0]; document.querySelector(`[data-tile="l${i}"]`).click(); document.querySelector(`[data-tile="r${i}"]`).click(); }); await reopen();
  await p.evaluate(() => { session.i = session.queue.findIndex(q => q.type === 'boss'); renderSession(); $('boss-show').click(); $('boss-hit').click(); saveSession(); }); await reopen();
  await p.evaluate(() => { session.i = session.queue.length - 1; renderSession(); $('story-prep')?.click(); $('story-next').click(); $('story-next').click(); }); await reopen();
  eq(await p.evaluate(() => appData.quest.days[today()]), 1, 'the session is counted once, not again after the reload');
  eq(p.errors.join(), '', 'browser errors');
});

await test('story: each session unlocks one scene, an unread one waits on the home screen, and a choice changes later scenes', async () => {
  const p = await legPage();
  const r = await p.evaluate(() => { const S = id => Quest.story.scenes.find(s => s.id === id), text = id => Quest.script(S(id)).filter(Array.isArray).map(l => l[1]).join('');
    const out = {}; appData.quest.picks.s15 = [0, 1]; out.sea = text('s19'); appData.quest.picks.s15 = [1, 1]; out.train = text('s19'); delete appData.quest.picks.s15;
    appData.quest.got.s01 = today(); appData.quest.days[today()] = 1; render(); out.waiting = $('scene-start')?.textContent; $('scene-start').click(); out.kind = session.queue[0].type; out.count = appData.quest.days[today()]; closeSheet(); return out; });
  yes(r.sea !== r.train && r.sea.includes('海の前') && r.train.includes('赤い電車の中'), 'the memory you chose is the one that comes true'); yes(/Read the scene/.test(r.waiting), 'home offers the unread scene'); eq(r.kind, 'story', 'opens it'); eq(r.count, 1, 'reading it is not a second session');
  // The content itself: every line can be read (each kanji word has its reading), heard and seen.
  const story = JSON.parse(fs.readFileSync(ROOT + 'data/story.json', 'utf8')), rec = JSON.parse(fs.readFileSync(ROOT + 'speech/index.json', 'utf8')), ids = new Set(story.scenes.map(s => s.id)), bad = [], queue = new Set(JSON.parse(fs.readFileSync(ROOT + 'data/audio_queue.json', 'utf8')));   // lines waiting to be recorded: the phone's voice reads them
  for (const s of story.scenes) { if (!fs.existsSync(ROOT + `images/story/${s.id}.jpg`)) bad.push('picture ' + s.id); if (s.choices.length !== 2) bad.push('choices ' + s.id);
    const lines = [...s.lines, ...s.choices.flatMap(c => c.lines), ...s.end];
    for (const l of lines) { if (!rec[l[1]] && !queue.has(l[1])) bad.push('audio ' + l[1]); if (!l[2]) bad.push('English ' + l[1]); if (l[0] !== 'n' && !story.who[l[0]]) bad.push('speaker ' + l[0]); for (const id of Object.keys(l[3] || {})) if (!ids.has(id) || id >= s.id) bad.push('when ' + id); }
    for (const t of [s.t, ...lines.map(l => l[1]), ...s.choices.map(c => c.ja)]) { let rest = '', pos = 0; for (const [a, n, r, , , m] of story.gl[t] || []) { if (a < pos) bad.push('overlap ' + t); rest += t.slice(pos, a); pos = a + n; if (!m || /[一-鿿]/.test(r)) bad.push('gloss ' + t); } if (/[一-鿿]/.test(rest + t.slice(pos))) bad.push('no reading: ' + t); } }
  eq(bad.join(' / '), '', 'story content'); eq(p.errors.join(), '', 'browser errors');
});

await test('no headphones: a session has no listening question and the story stays silent', async () => {
  const p = await legPage();
  const r = await p.evaluate(() => { let played = 0; const real = playRecorded; window.playRecorded = () => played++; localStorage.setItem('kanji_srs_voice', '1'); setQuiet(20); $('leg-start') || render(); Quest.start(); const listening = session.queue.filter(it => isListening(it)).length, exam = session.queue.some(it => it.type === 'exam');
    session.i = session.queue.length - 1; renderSession(); $('story-prep')?.click(); $('story-next').click(); const quiet = played; setQuiet(0); $('story-next').click(); return { listening, exam, quiet, loud: played }; });
  eq(r.listening, 0, 'listening questions'); yes(r.exam, 'a reading one instead'); eq(r.quiet, 0, 'nothing read aloud'); yes(r.loud > 0, 'read aloud again once audio is back on');
});

await test('speed match fits one screen, and a tap never moves the page (match, sentence parts, reading questions)', async () => {
  const p = await legPage(), sizes = [];
  for (const [width, height] of [[390, 844], [390, 660], [375, 560], [320, 480]]) { await p.setViewportSize({ width, height });
    sizes.push(await p.evaluate(() => { const len = v => Quest.short(v).length, ks = VOCAB.filter(v => vform(v) === 'kanji').sort((a, b) => len(b) - len(a)).slice(0, 5).map(v => 'v:' + v.w); let over = 0, cut = 0;
      for (const by of ['m', 'r']) { session = { queue: [{ type: 'match', mode: 'play', by, keys: ks, left: [0, 1, 2, 3, 4], right: [4, 3, 2, 1, 0], ok: [], miss: [], ms: 0 }], i: 0, done: 0, kind: 'study', type: 'all', path: true, leg: 1, missed: 0 }; openSheet();
        over += $('sheet').scrollHeight - $('sheet').clientHeight; cut += [...document.querySelectorAll('.tile')].filter(t => t.scrollHeight > t.clientHeight + 1 || t.getBoundingClientRect().bottom > innerHeight).length; }
      const all = VOCAB.filter(v => vform(v) === 'kanji').sort((a, b) => len(b) - len(a)).slice(0, 14).map(v => 'v:' + v.w);   // the hard board, with the longest meanings
      session = { queue: [{ type: 'match', mode: 'play', by: 'm', hard: true, keys: all.slice(0, 8), next: [3, 4, 5, 6, 7], decoys: all.slice(8, 11).map(k => ({ t: Quest.short(BY_WORD[k.slice(2)]), k, of: 0 })), left: [0, 1, 2], right: [8, 1, 9, 0, 10, 2], ok: [], miss: [], mix: {}, ms: 0 }], i: 0, done: 0, kind: 'study', type: 'all', path: true, leg: 1, missed: 0 }; openSheet();
      over += $('sheet').scrollHeight - $('sheet').clientHeight; cut += [...document.querySelectorAll('.tile')].filter(t => t.scrollHeight > t.clientHeight + 1 || t.getBoundingClientRect().bottom > innerHeight).length;
      session = null; return over + ' over, ' + cut + ' cut'; })); }
  eq([...new Set(sizes)].join(' / '), '0 over, 0 cut', 'all ten tiles on screen, with the longest meanings, at every size');
  await p.setViewportSize({ width: 320, height: 420 });
  const r = await p.evaluate(() => { const s = $('sheet'), out = {}, open = (item, extra = {}) => { session = Object.assign({ queue: [item, { type: 'story', mode: 'play', at: 0 }], i: 0, revealed: false, done: 0, kind: 'study', type: 'all', path: true, leg: 1, missed: 0 }, extra); openSheet(); };
    const stays = (name, tap) => { s.scrollTop = 60; const a = s.scrollTop; tap(); out[name] = a > 0 && Math.abs(s.scrollTop - a) < 2; };
    const g = GRAMMAR.find(g => g.order), read = EXAM.read.find(x => x.questions.length > 1);
    open(Object.assign(grammarQuiz(g, 'order'), { gate: true })); stays('door', () => document.querySelector('[data-chunk]').click());
    open({ type: 'exam', mode: 'exam', x: read, answers: [] }); stays('reading', () => document.querySelector('[data-eopt="0:0"]').click());
    open({ type: 'exam', mode: 'exam', x: read, answers: [] }, { path: false, leg: 0 }); stays('planner reading', () => document.querySelector('[data-eopt="0:0"]').click());
    const ks = Object.keys(appData.cards).filter(k => k.startsWith('v:')).slice(0, 4); open({ type: 'boss', mode: 'play', boss: 1, keys: ks, hp: 4, max: 4, hearts: 5, miss: [], again: [] }); $('boss-show').click(); s.scrollTop = 40; $('boss-hit').click(); out['next word at the top'] = s.scrollTop === 0; session = null; return out; });
  for (const [k, v] of Object.entries(r)) yes(v, k);
  eq(p.errors.join(), '', 'browser errors');
});

await test('the next scene is only hinted at, never to be guessed; the box after a boss holds a surprise, and three of a kind open a secret letter', async () => {
  const p = await legPage();
  const r = await p.evaluate(() => { const q = s => document.querySelector(s), out = {}, end = item => { session = { queue: [item, { type: 'story', mode: 'play', at: 0 }], i: 0, revealed: false, done: 0, kind: 'study', type: 'all', path: true, leg: 1, missed: 0 }; openSheet(); };
    // A box: closed until tapped, one thing, saved at once, never the same thing twice, never one from people you haven't met.
    end({ type: 'find', mode: 'play', n: 2 }); out.before = Quest.finds; $('find-open').click(); out.two = Quest.finds; out.saved = Object.keys(JSON.parse(localStorage.getItem('kanji_srs_data')).quest.found).length; out.early = Object.keys(appData.quest.found).filter(k => /^(ken|aoki|x)/.test(k)).length;
    renderSession(); out.again = Quest.finds; session = null; Quest.click({ dataset: {}, id: 'go-finds' }); out.names = /ケン|青木|？？？/.test($('modal-body').textContent); $('modal').hidden = true; session = null; $('sheet').hidden = $('answer-bar').hidden = true;
    for (const s of Quest.story.scenes) if (s.id <= 's08') appData.quest.read[s.id] = today();
    appData.quest.found = { cat0: today(), cat1: today(), cat2: today() }; render(); out.sealed = !q('[data-letter]'); $('go-finds').click(); out.why = $('modal-body').textContent.includes('sealed until chapter 3'); $('modal').hidden = true;
    appData.quest.read.s09 = today(); render(); q('[data-letter]').click(); out.letter = $('modal-body').textContent.includes('魚'); out.opened = !!appData.quest.opened.cat; $('modal').hidden = true; out.gone = !q('[data-letter]');
    // Every thing can be found, and the box disappears when there is nothing left.
    for (const s of Quest.story.scenes) appData.quest.read[s.id] = today(); let n = 0; while (Quest.find() && n++ < 40) appData.quest.found[Quest.find().id] = today(); out.all = Quest.finds === Quest.items.length;
    end({ type: 'find', mode: 'play', n: 1 }); out.skipped = session.queue[session.i]?.type !== 'find'; session = null; $('sheet').hidden = $('answer-bar').hidden = true;
    return out; });
  eq(r.before, 0, 'nothing before the box opens'); eq(r.two, 2, 'the box opens'); eq(r.saved, 2, 'saved at once'); eq(r.early, 0, 'nothing from people not met yet'); eq(r.again, 2, 'a redraw finds nothing more'); eq(r.names, false, 'people not met yet are not named');
  yes(r.sealed && r.why, 'a complete set stays sealed until its chapter'); yes(r.letter && r.opened && r.gone, 'then the letter opens'); yes(r.all, 'everything can be found'); yes(r.skipped, 'no empty box');
  await p.reload(); await p.waitForFunction(() => Quest.story);
  const g = await p.evaluate(() => { appData.quest = Quest.blank(); appData.quest.got.s01 = appData.quest.read.s01 = today(); session = { queue: [{ type: 'story', mode: 'play', at: 0 }], i: 1, revealed: false, done: 3, kind: 'study', type: 'all', path: true, leg: 1, missed: 0 }; openSheet();
    const q = s => document.querySelector(s), told = $('sheet').textContent, n = document.querySelectorAll('.rail-card .tile, [data-guess]').length, tease = !!q('.next-up em')?.textContent, day = !!q('.leg-dots'); closeSheet();
    const veiled = !!q('.quest-art.veiled');
    const m = Quest.merge({ hooks: { 'v:嵐': ['old', 5] }, fights: { a: [addDays(today(), -2)], b: [addDays(today(), -20)] }, guess: { s02: [1, 50], s03: [7, 1] }, found: { cat0: '2026-12-02' }, opened: { cat: '2026-12-03' } }, { hooks: { 'v:嵐': ['new', 9] }, fights: { a: [today()] }, guess: { s02: [0, 90] }, found: { cat0: '2026-12-01', ken1: '2026-12-05' } });
    return { told, n, tease, day, veiled, m: JSON.stringify([m.guess, m.found, m.opened]), h: m.hooks['v:嵐'][0] + ' ' + m.fights.a.length + ' ' + !m.fights.b }; });
  eq(g.h, 'new 2 true', 'own hooks: the latest wording; fights of the last week');
  eq(g.n, 0, 'nothing to guess'); yes(g.tease && g.day, 'the day, with the question the next scene answers'); yes(!/truth|What do you think/i.test(g.told), 'no spoiler, no bet'); yes(g.veiled, 'the next picture is veiled');
  eq(g.m, JSON.stringify([{ s02: [1, 50] }, { cat0: '2026-12-01', ken1: '2026-12-05' }, { cat: '2026-12-03' }]), 'merged across devices');
  const story = JSON.parse(fs.readFileSync(ROOT + 'data/story.json', 'utf8')), rec = JSON.parse(fs.readFileSync(ROOT + 'speech/index.json', 'utf8')), bad = [];
  for (const s of story.scenes.slice(1)) if (s.guess?.[1].length !== 3 || new Set(s.guess[1]).size !== 3) bad.push('guess ' + s.id);
  for (const f of story.finds) { if (f.items.length !== 3) bad.push(f.id); if (!fs.existsSync(ROOT + `images/story/letter-${f.id}.jpg`)) bad.push('picture ' + f.id); for (const t of [f.t, ...f.items.flatMap(i => [i.ja, i.note[0]]), ...f.lines.map(l => l[1])]) { let rest = '', pos = 0; for (const [a, n, x] of story.gl[t] || []) { rest += t.slice(pos, a); pos = a + n; if (/[一-鿿]/.test(x)) bad.push(t); } if (/[一-鿿]/.test(rest + t.slice(pos))) bad.push('no reading: ' + t); } for (const t of [...f.items.map(i => i.note[0]), ...f.lines.map(l => l[1])]) if (!rec[t]) bad.push('audio: ' + t); }
  eq(bad.join(' / '), '', 'content'); eq(p.errors.join(), '', 'browser errors');
});

await test('exam practice in a session: dialogues and texts take turns, long texts wait for the weekend, a late file still gives its question', async () => {
  const p = await legPage();
  const r = await p.evaluate(() => { const kinds = [], long = [];
    for (let n = 0; n < 30; n++) { const it = Quest.practice(n), k = EXAM.dlg.includes(it.x) ? 'dlg' : EXAM.qr.includes(it.x) ? 'qr' : 'read'; kinds.push(k); if (it.x.kind === 'long' && !it.how) long.push(it.x.id); appData.practice[it.x.id] = { d: today(), ok: 1, n: 1 }; }
    const count = k => kinds.filter(x => x === k).length, weekend = isWeekend(today());
    const exam = EXAM; EXAM = { qr: [], dlg: [], read: [], vocab: {} }; Quest.start(); const before = session.queue.some(it => it.type === 'exam'); EXAM = exam; Quest.examReady(); Quest.examReady();
    const at = session.queue.findIndex(it => it.type === 'exam'), n = session.queue.filter(it => it.type === 'exam').length;
    return { d: count('dlg'), t: count('read'), q: count('qr'), first: kinds.slice(0, 3).join(), long: weekend ? 0 : long.length, before, n, ok: at > 0 && session.queue[at + 1].type === 'boss' }; });
  eq([r.d, r.t, r.q].join(), '15,10,5', 'half dialogues, a third texts'); eq(r.first, 'dlg,read,dlg', 'the first day has both'); eq(r.long, 0, 'no whole long text on a weekday');
  eq(r.before, false, 'no question without the file'); eq(r.n, 1, 'one question once it is there'); yes(r.ok, 'before the boss'); eq(p.errors.join(), '', 'browser errors');
});

await test('new cards get their first check before anything else, and fewer new ones come while many wait', async () => {
  const p = await legPage();
  const r = await p.evaluate(() => { const learn = (x, d) => appData.cards[x.kanji] = { stability: 2, difficulty: 5, reps: 1, lapses: 0, lastReview: addDays(today(), d), due: addDays(today(), d + 1) };
    for (const c of Object.values(appData.cards)) if (c.reps === 3) c.reps = 4;   // settled cards
    const two = DECK.slice(60, 62); two.forEach(x => learn(x, -1)); let q = Quest.build(RailPath.duePool(), 0); const has = x => q.some(it => it.x === x && it.mode === 'quiz'), first = two.every(has), few = q.filter(it => it.mode === 'learn' && it.type !== 'part').length;
    DECK.slice(62, 95).forEach(x => learn(x, -2)); q = Quest.build(RailPath.duePool(), 0); return { first, few, checks: q.filter(it => it.type === 'kanji' && it.mode === 'quiz' && appData.cards[it.x.kanji].reps === 1).length, less: q.filter(it => it.mode === 'learn' && it.type !== 'part').length }; });
  yes(r.first, 'yesterday’s kanji are asked today'); yes(r.checks >= 4, 'four places when many wait: ' + r.checks); yes(r.few > r.less && r.less >= 3, `fewer new cards: ${r.few} then ${r.less}`); eq(p.errors.join(), '', 'browser errors');
});

await test('a second tap right after the answer opens is ignored, and the last answer can be undone', async () => {
  const p = await legPage();
  await p.evaluate(() => { const v = VOCAB.filter(v => appData.cards['v:' + v.w]?.reps === 3).slice(0, 3); window.K = v.map(x => 'v:' + x.w); K.forEach(k => { appData.cards[k].due = today(); }); session = { queue: v.map(x => ({ type: 'vocab', x, task: 'read', mode: 'quiz' })), i: 0, revealed: false, done: 0, kind: 'study', type: 'all', path: true, leg: 1, missed: 0 }; openSheet(); });
  const state = () => p.evaluate(() => JSON.stringify([appData.cards[K[0]], appData.history, appData.historyOk, appData.calib, appData.stats, appData.events.length, session.i, session.done]));
  const before = await state(); await p.click('#a-reveal'); await p.click('[data-g="3"]'); eq(await state(), before, 'the slip grades nothing');
  await p.waitForTimeout(480); await p.click('[data-g="3"]'); yes(await state() !== before, 'a real tap does');
  await p.click('#path-undo', { timeout: 3000 }); eq(await state(), before, 'everything as before'); yes(await p.isVisible('[data-g="1"]'), 'the same card, open'); await p.waitForTimeout(480);
  await p.click('[data-g="1"]'); const c = await p.evaluate(() => [appData.cards[K[0]].reps, appData.cards[K[0]].lapses, appData.history[today()], session.i, !!document.querySelector('#path-undo')].join()); eq(c, '4,6,1,1,true', 'graded once');
  await p.click('#a-reveal'); await p.waitForTimeout(480); await p.click('#only-reading'); await p.click('#path-undo'); await p.waitForTimeout(480); await p.click('[data-g="3"]'); eq(await p.evaluate(() => appData.cards[K[1]].lapses), 0, 'undo forgets "only knew the reading" too');
  eq(p.errors.join(), '', 'browser errors');
});

await test('a session paused before midnight goes on the next day, without the cards that are no longer due', async () => {
  const p = await legPage(); await p.waitForFunction(() => typeof EXAMPLES === 'object');
  const r = await p.evaluate(() => { Quest.start(); session.i = 2; closeSheet(); const s = JSON.parse(localStorage.getItem('kanji_srs_session')); s.day = addDays(today(), -1); s.s.leg = 3; const next = s.s.queue.slice(2).find(it => ['kanji', 'vocab'].includes(it.type) && it.mode === 'quiz'); appData.cards[next.x].lastReview = today(); appData.cards[next.x].due = addDays(today(), 9); saveData(); localStorage.setItem('kanji_srs_session', JSON.stringify(s)); return { key: next.x }; });
  await p.reload(); await p.waitForFunction(() => Quest.story && (session || parked)); if (await p.evaluate(() => !session)) await p.evaluate(() => resumeSession());
  const a = await p.evaluate(k => ({ leg: session.leg, i: session.i, boss: session.queue.some(q => q.type === 'boss'), gone: !session.queue.slice(session.i).some(q => q.x && keyOf(q.type, q.x) === k) }), r.key);
  eq(a.leg, 1, 'counted as today’s'); eq(a.i, 2, 'where it stopped'); yes(a.boss, 'with its boss'); yes(a.gone, 'without the card already done');
  const old = await p.evaluate(() => { closeSheet(); const s = JSON.parse(localStorage.getItem('kanji_srs_session')); s.day = addDays(today(), -2); return JSON.stringify(s); }); await p.evaluate(s => { localStorage.setItem('kanji_srs_session', s); saveSession = () => {}; }, old);
  await p.reload(); await p.waitForFunction(() => Quest.story && EXAM.qr.length); eq(await p.evaluate(() => !!(session || parked)), false, 'two days later it is a new day'); eq(p.errors.join(), '', 'browser errors');
});

await test('words are asked inside their sentences and grammar as a gap to fill; knowing a word on sight is no lapse', async () => {
  const p = await legPage(); await p.waitForFunction(() => typeof EXAMPLES === 'object' && EXAMPLES);
  const r = await p.evaluate(() => { const q = s => document.querySelector(s), out = {}, open = it => { session = { queue: [it, { type: 'find', mode: 'play', n: 1 }], i: 0, revealed: false, done: 0, kind: 'study', type: 'all', path: true, leg: 1, missed: 0 }; openSheet(); };
    const its = VOCAB.filter(v => appData.cards['v:' + v.w]?.reps === 3 && !appData.cards['v:' + v.w].lapses).map(v => { appData.cards['v:' + v.w].stability = 20; return RailPath.practiceCard('vocab', v); }), gaps = its.filter(it => it.gap); out.many = gaps.length;
    out.leak = gaps.filter(it => { open(it); return q('.gap').textContent.includes(it.x.w) || !q('.gap .blank'); }).map(it => it.x.w).join();
    const it = gaps[0], key = 'v:' + it.x.w, c0 = { ...appData.cards[key] }; open(it); $('a-reveal').click(); out.full = q('.gap').textContent.replace(/[\u3041-\u3096]/g, '').includes(it.x.w.replace(/[\u3041-\u3096]/g, '')); $('gap-saw').click();
    const c = appData.cards[key]; out.same = [c.reps === c0.reps, c.lapses === c0.lapses, c.stability === c0.stability, c.due === addDays(today(), 1)].join();
    const g = RailPath.practiceCard('grammar', GRAMMAR.find(g => g.fill && appData.cards['g:' + g.id])); open(g); out.hidden = !q('[data-opt]') && !!$('show-choices'); $('show-choices').click(); q(`[data-opt="${g.f.answer}"]`).click(); out.right = session.queue[0].correct; $('had-it').click(); out.graded = appData.cards['g:' + g.x.id].reps; out.mode = appData.events.at(-1).mode;
    const g2 = RailPath.practiceCard('grammar', GRAMMAR.filter(g => g.fill && appData.cards['g:' + g.id])[1]), k2 = 'g:' + g2.x.id, b2 = { ...appData.cards[k2] }; open(g2); $('show-choices').click(); q(`[data-opt="${g2.f.answer}"]`).click(); $('gap-saw').click(); out.saw = [appData.cards[k2].reps === b2.reps, appData.cards[k2].lapses === b2.lapses, appData.cards[k2].due === addDays(today(), 1)].join();
    out.again = RailPath.practiceCard('vocab', it.x).gap === undefined;
    const hid = (w, ja) => { const v = BY_WORD[w], gl = (EXAMPLES[w] || []).find(e => e[0] === ja), at = gl[2].findIndex(g => g[3] === w); GL[ja] = gl[2]; return RailPath.gapHtml([ja, '', at], v).replace(/<rt>.*?<\/rt>/g, '').replace(/<[^>]*>/g, ''); };
    out.stem = hid('驚く', '何が起こっても、私は驚きません。');
    session = null; $('sheet').hidden = $('answer-bar').hidden = true; return out; });
  yes(r.many >= 10, 'sentences found: ' + r.many); eq(r.leak, '', 'the sentence never shows the word'); yes(r.full, 'the answer shows it whole'); eq(r.same, 'true,true,true,true', 'no lapse, back tomorrow'); yes(r.hidden && r.right, 'choices only when asked for'); eq(r.graded, 4, 'graded once'); eq(r.mode, 'recall', 'known before the choices'); eq(r.saw, 'true,true,true', 'right, but only once seen: back tomorrow, no lapse'); yes(r.again, 'next time the plain word is asked'); eq(r.stem, '何が起こっても、私は（　　）きません。', 'the ending stays in view'); eq(p.errors.join(), '', 'browser errors');
});

await test('doors with more than one right order accept them all', async () => {
  const p = await legPage();
  const r = await p.evaluate(() => { const bad = []; let n = 0; for (const g of GRAMMAR) appData.cards['g:' + g.id] = { stability: 5, difficulty: 5, reps: 2, lapses: 0, lastReview: addDays(today(), -9), due: today() }; for (const x of GRAMMAR.filter(g => g.order)) for (const [order, good] of [[[0, 1, 2, 3], true], ...(x.order.alt || []).map(a => [a, true]), [[3, 2, 1, 0], false]]) { n++;
    session = { queue: [Object.assign(grammarQuiz(x, 'order'), { gate: true })], i: 0, revealed: false, done: 0, kind: 'study', type: 'all', path: true, leg: 1, missed: 0 }; openSheet(); for (const i of order) pickChunk(session.queue[0].order.pool.findIndex(o => o.i === i)); if (session.queue[0].correct !== good || (good && document.querySelector('.slot.wrong'))) bad.push(x.id + order); }
    session = null; $('sheet').hidden = $('answer-bar').hidden = true; return { n, bad, alts: GRAMMAR.filter(g => g.order?.alt).length }; });
  eq(r.bad.join(), '', 'orders'); eq(r.alts, 8, 'sentences with several orders'); eq(p.errors.join(), '', 'browser errors');
});

await test('tap readings: one day is いちにち, 気に入る is きにいる, 四つ is よっつ, and no checked mistake comes back', async () => {
  const bad = [], fixes = JSON.parse(fs.readFileSync(ROOT + 'data/gloss_audit.json', 'utf8')), look = (t, w) => { const s = t.slice(w[0], w[0] + w[1]), k = `${s}|${w[2]}|${w[4]}`;
    if ((fixes.read[k] && !(fixes.keep[k] || []).some(x => t.includes(x))) || (/^一日/.test(s) && /ついたち/.test(w[2])) || (/気に入[っりらる]/.test(s) && /きにはい/.test(w[2])) || (/^[一二三四五六七八九]つ$/.test(s) && !/^(ひとつ|ふたつ|みっつ|よっつ|いつつ|むっつ|ななつ|やっつ|ここのつ)$/.test(w[2]))) bad.push(k + ' ' + t.slice(0, 20)); };
  const walk = o => { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (k === 'gl' && v && !Array.isArray(v)) for (const [t, ws] of Object.entries(v)) (ws || []).forEach(w => look(t, w)); else walk(v); };
  for (const f of ['grammar.json', 'exam.json', 'data/story.json']) walk(JSON.parse(fs.readFileSync(ROOT + f, 'utf8')));
  for (const l of Object.values(JSON.parse(fs.readFileSync(ROOT + 'examples.json', 'utf8')))) for (const [t, , ws] of l) (ws || []).forEach(w => look(t, w));
  eq(bad.slice(0, 8).join(' / '), '', 'readings');
});

await test('skipping audio in a daily session swaps the dialogue for a text, and Stats counts only answers from memory', async () => {
  const p = await legPage();
  const r = await p.evaluate(() => { const v = VOCAB.filter(v => appData.cards['v:' + v.w]?.reps === 3), dlg = Quest.practice(0); session = { queue: [{ type: 'vocab', x: v[0], task: 'read', mode: 'quiz' }, dlg, { type: 'find', mode: 'play', n: 1 }], i: 0, revealed: false, done: 0, kind: 'study', type: 'all', path: true, leg: 1, missed: 0 }; openSheet(); const heard = isListening(dlg); skipAudio();
    const out = { heard, n: session.queue.length, text: session.queue[1].x.id.startsWith('rd') }; session = null; $('sheet').hidden = $('answer-bar').hidden = true;
    for (let i = 0; i < 40; i++) appData.events.push({ id: 'e' + i, key: 'v:' + v[0].w, day: today(), at: Date.now() + i, skill: 'meaning', task: 'read', mode: i < 20 ? 'recall' : 'choice', grade: i < 10 || i >= 20 ? 3 : 1, first: true, practice: false }); appData.history[today()] = 40; appData.historyOk[today()] = 30;
    view = 'stats'; render(); out.memory = document.querySelector('.tk-v').textContent; view = 'today'; render(); return out; });
  yes(r.heard, 'a listening question'); eq(r.n, 3, 'nothing is lost'); yes(r.text, 'a text takes its place'); eq(r.memory, '50%', 'picks don’t count as memory'); eq(p.errors.join(), '', 'browser errors');
});

await test('grammar answered wrong shows its picture and hook, the full card folded; right shows neither; every grammar point has a hook and a picture', async () => {
  const p = await legPage();
  const r = await p.evaluate(() => { const x = GRAMMAR.find(g => g.fill && g.order && appData.cards['g:' + g.id]), out = [], q = s => document.querySelector(s);
    for (const good of [true, false]) { const it = RailPath.practiceCard('grammar', x); session = { queue: [it, { type: 'find', mode: 'play', n: 1 }], i: 0, revealed: false, done: 0, kind: 'study', type: 'all', path: true, leg: 1, missed: 0 }; openSheet(); $('show-choices').click(); q(`[data-opt="${it.f.choices.findIndex((_, i) => (i === it.f.answer) === good)}"]`).click();
      out.push([!!q('.lead-hook img') && q('.lead-hook .story').checkVisibility(), [...document.querySelectorAll('.rail-card details')].some(d => d.open)].join()); }
    session = null; $('sheet').hidden = $('answer-bar').hidden = true; return out; });
  eq(r.join(' '), 'false,false true,false', 'the hook when wrong, nothing unfolded');
  eq(grammar.filter(g => !g.mn?.hook || !g.img || !fs.existsSync(ROOT + g.img)).map(g => g.id).join(), '', 'every point has its hook and picture'); eq(p.errors.join(), '', 'browser errors');
});

await test('new cards teach the words of the scenes ahead first, and every chapter of book 2 holds at least 30 N3 words', async () => {
  const p = await legPage();
  const r = await p.evaluate(() => { const c0 = JSON.stringify(appData.cards), ahead = Quest.storyWords(), open = newQueueOf('vocab', 9999), can = [...new Set([...open, ...VOCAB.filter(v => v.jl === 'n3' && !appData.cards['v:' + v.w] && unlocked('vocab', v))])].filter(v => ahead.has(v.w)), got = Quest.lessons(8, 0).filter(it => it.type === 'vocab').map(it => it.x.w);
    const nearest = can.sort((a, b) => ahead.get(a.w) - ahead.get(b.w)).slice(0, got.length).map(v => v.w), known = [...ahead.keys()].some(w => appData.cards['v:' + w]);
    for (const s of [...Quest.story.scenes, ...Quest.team.scenes]) appData.quest.read[s.id] = today();
    return { got, nearest, known, none: Quest.storyWords().size, after: Quest.lessons(4, 0).length, same: JSON.stringify(appData.cards) === c0 }; });
  yes(r.got.length >= 3, 'new words offered'); eq(r.got.join(), r.nearest.join(), 'the nearest scenes first'); eq(r.known, false, 'never a word you already have'); eq(r.none, 0, 'nothing left once all is read'); eq(r.after, 4, 'and new cards go on as before'); yes(r.same, 'no card touched');
  const story = JSON.parse(fs.readFileSync(ROOT + 'data/story.json', 'utf8')), n3 = new Set(vocab.filter(v => v.jl === 'n3').map(v => v.w));
  eq(story.scenes.map(s => s.id).join(), Array.from({ length: story.scenes.length }, (_, i) => 's' + String(i + 1).padStart(2, '0')).join(), 'scene ids stay in order');
  for (let ch = 8; ch <= 28; ch++) for (const pick of [0, 1]) { const have = new Set(story.scenes.filter(s => s.ch === ch).flatMap(s => [...s.lines, ...s.choices[pick].lines, ...s.end]).flatMap(l => story.gl[l[1]]).map(w => w[3]).filter(w => n3.has(w))); yes(have.size >= 30, `chapter ${ch}: ${have.size} N3 words`); }
  eq(p.errors.join(), '', 'browser errors');
});

await browser.close(); server.kill();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
