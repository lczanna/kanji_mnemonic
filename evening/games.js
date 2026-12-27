'use strict';

// The daily sessions: about 15 minutes of games on the same cards as everything else, ending with the next scene of
// a story (data/story.json, tools/gen_story.py). Three a day is the goal; each is complete on its own.
//
// Progress rules: a card is graded at most once a day, here as anywhere (canGrade); a game only ever adds a review to
// a card through schedule(), like the plain cards do. Story and session records live in appData.quest: only added to,
// merged across devices by merge().
const Quest = (() => {
  const GOAL = 3;
  let story = null, clock = 0;
  const blank = () => ({ days: {}, got: {}, read: {}, picks: {}, best: {}, won: 0 });
  const validDay = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d);
  // Every device's copy counts: most sessions per day, each scene's earliest date, the first choice made, the best time.
  function merge(...copies) {
    const n = blank();
    for (const q of copies) {
      if (!q || typeof q !== 'object') continue;
      for (const [d, k] of Object.entries(q.days || {})) if (validDay(d) && Number.isInteger(k) && k > 0) n.days[d] = Math.max(n.days[d] || 0, Math.min(k, 99));
      for (const f of ['got', 'read']) for (const [id, d] of Object.entries(q[f] || {})) if (validDay(d) && (!n[f][id] || d < n[f][id])) n[f][id] = d;
      for (const [id, p] of Object.entries(q.picks || {})) {
        if (!Array.isArray(p) || (p[0] !== 0 && p[0] !== 1) || !Number.isFinite(p[1])) continue;
        const o = n.picks[id];
        if (!o || p[1] < o[1] || (p[1] === o[1] && p[0] < o[0])) n.picks[id] = [p[0], p[1]];
      }
      for (const [k, s] of Object.entries(q.best || {})) if (Number.isFinite(s) && s > 0) n.best[k] = Math.min(n.best[k] || Infinity, s);
      if (Number.isInteger(q.won)) n.won = Math.max(n.won, q.won);
    }
    return n;
  }
  const data = () => appData.quest ||= blank();
  const scenes = () => story ? story.scenes : [];
  const byId = id => scenes().find(s => s.id === id);
  const legs = (d = today()) => data().days[d] || 0;
  const goal = () => [1, 2, 3].includes(appData.settings.legGoal) ? appData.settings.legGoal : GOAL;
  const unread = () => scenes().find(s => data().got[s.id] && !data().read[s.id]) || null;   // unlocked, not read yet
  const upcoming = () => scenes().find(s => !data().got[s.id] && !data().read[s.id]) || null;
  const lastRead = () => scenes().filter(s => data().read[s.id]).at(-1) || null;
  function load(x) {
    if (!x || !Array.isArray(x.scenes)) return;
    story = x;
    Object.assign(GL, x.gl || {});
    if (session?.queue[session.i]?.type === 'story') renderSession();
  }

  // ---------- grading ----------
  const cardOf = key => appData.cards[key];
  const canGrade = key => { const c = cardOf(key); return !!c && c.due <= today() && (!c.reps || c.lastReview !== today()); };
  const wordOf = key => BY_WORD[key.slice(2)];
  // One game answer on one word. Picking an answer proves less than recalling it, so after a right one the word comes
  // back a little sooner than after a recall.
  function credit(key, ok, by, ms) {
    if (!canGrade(key)) return;
    const it = { type: 'vocab', x: wordOf(key), mode: 'quiz', task: by === 'r' ? 'readOnly' : 'meaningOnly', opts: [1], rt: Math.round(ms), game: true };
    const g = ok ? 3 : 1, event = recordAnswer(it, g, key);
    schedule(key, g, it, event);
    const c = cardOf(key), gap = daysBetween(today(), c.due);
    if (ok && gap > 1) c.due = addDays(today(), Math.max(1, Math.round(gap * 0.7)));
    logReview(ok);
    session.done++;
    session.tally ||= { n: 0, ok: 0 };
    session.tally.n++; if (ok) session.tally.ok++;
  }
  // Another tab may have moved on: take its answers in before grading. False: the page is about to reload.
  function fresh() { try { return readOtherTab() !== false; } catch { storageOk = false; return true; } }

  // ---------- what a card shows in a game ----------
  const front = v => vform(v) === 'kanji' ? esc(v.w) : soundFront(v);
  const short = v => {
    const m = v.m.split(/[;/]/)[0].replace(/^\s*\([^)]*\)\s*/, '').replace(/\s*\((v\.[ti]\.|written expression)\)/g, '').trim() || v.m;
    if (m.length <= 36) return m;
    let out = '';   // a long list of synonyms: the first few say it
    for (const x of m.split(/,\s+(?![^(]*\))/)) { if (out && out.length + x.length > 34) break; out += (out ? ', ' : '') + x; }
    return out;
  };
  const wordsIn = m => new Set(m.toLowerCase().replace(/\([^)]*\)/g, ' ').match(/[a-z]{3,}/g) || []);
  const clash = (a, b) => { if (a.w === b.w || short(a).toLowerCase() === short(b).toLowerCase()) return true; const A = wordsIn(a.m); return [...wordsIn(b.m)].some(x => A.has(x) && x !== 'the' && x !== 'one'); };
  const studiedWords = () => VOCAB.filter(v => (cardOf('v:' + v.w)?.reps || 0) >= 1);

  // ---------- building a session ----------
  function board(pool, by, n = 5) {
    const out = [];
    for (const r of pool) {
      if (r.type !== 'vocab' || (by === 'r' && (vform(r.x) !== 'kanji' || r.x.r === r.x.w))) continue;
      if (out.some(o => by === 'r' ? o.x.r === r.x.r : clash(o.x, r.x))) continue;
      out.push(r);
      if (out.length === n) break;
    }
    if (out.length < 3) return null;
    const keys = out.map(r => r.key), idx = keys.map((_, i) => i);
    return { rows: out, it: { type: 'match', mode: 'play', by, keys, left: shuffle(idx), right: shuffle(idx), ok: [], miss: [], ms: 0 } };
  }
  function lessons(n, serial) {
    const limits = { kanji: 'newPerDay', vocab: 'vocabPerDay', grammar: 'grammarPerDay' }, out = [], seen = new Set();
    const turn = ['vocab', 'grammar', 'vocab', 'kanji'];
    for (let i = 0; out.length < n && i < n * 4; i++) {
      const type = turn[(i + serial) % 4];
      if (Number(appData.settings[limits[type]]) === 0) continue;
      const x = newQueueOf(type, 6).find(x => !seen.has(keyOf(type, x)));
      const it = x && withParts([{ type, x, mode: 'learn' }])[0], key = it && keyOf(it.type, it.x);
      if (!it || seen.has(key)) continue;
      seen.add(key); out.push(it);
    }
    return out;
  }
  function practice(n) {
    const items = practiceItems(true), text = items.find(it => !isListening(it) && it.x.kind !== 'long');
    return (n % 2 ? text || items.find(isListening) : items.find(isListening) || text) || null;
  }
  function build(pool, n) {
    const left = pool.slice(), cut = rows => rows.forEach(r => left.splice(left.indexOf(r), 1));
    // The boss holds the words you miss most, then the ones closest to being forgotten.
    const hard = left.filter(r => r.type === 'vocab').sort((a, b) => (b.c.lapses || 0) - (a.c.lapses || 0) || a.p - b.p).slice(0, 8);
    if (hard.length >= 4) cut(hard);
    // Match boards: words you are likely to get, but not the ones you could match in your sleep. (Sorted most familiar first.)
    const steady = () => { const ok = left.filter(r => r.type === 'vocab' && !needsRepair(r.c)); const from = Math.floor(ok.length * 0.15), band = ok.slice(from, from + Math.max(30, Math.floor(ok.length * 0.3)));
      return [...shuffle(band), ...ok.slice(0, from).reverse(), ...ok]; };
    const m = board(steady(), 'm'); if (m) cut(m.rows);
    const r = board(steady(), 'r'); if (r) cut(r.rows);
    // Sentences: grammar points that are due, put in order piece by piece.
    const gates = left.filter(x => x.type === 'grammar' && x.x.order).slice(0, 2); cut(gates);
    // Recall: some you know, some in between, some about to go. (The pool is sorted most familiar first.)
    const pick = at => { const x = left[Math.min(left.length - 1, Math.floor(left.length * at))]; if (x) cut([x]); return x; };
    const recall = [0.05, 0.4, 0.9, 0.2, 0.6, 0.1, 0.95, 0.3].map(pick).filter(Boolean).map(x => RailPath.practiceCard(x.type, x.x));
    const fresh = lessons(4, n * 4), verbs = typeof conjItems === 'function' ? conjItems(2) : [], test = practice(n);
    const gate = gates.map(x => Object.assign(grammarQuiz(x.x, 'order'), { gate: true }));
    const queue = [m && m.it, ...recall.slice(0, 4), ...fresh.slice(0, 2), ...gate.slice(0, 1), ...verbs.slice(0, 1), r && r.it,
      ...recall.slice(4), ...fresh.slice(2), ...gate.slice(1), ...verbs.slice(1), test].filter(Boolean);
    if (hard.length >= 4) queue.push({ type: 'boss', mode: 'play', boss: n % 3 + 1, keys: shuffle(hard.map(x => x.key)), hp: hard.length, max: hard.length, hearts: 5, miss: [], again: [] });
    return queue;
  }
  function start() {
    if (session || parked?.path || progressGate()) return;
    const held = new Set((parked?.queue.slice(parked.i) || []).filter(it => [...TYPES, 'part'].includes(it.type) && it.x).map(it => keyOf(it.type, it.x)));
    const n = legs(), queue = build(RailPath.duePool().filter(r => !held.has(r.key)), n);
    queue.push({ type: 'story', mode: 'play', at: 0, leg: true });
    session = { queue, i: 0, revealed: false, done: 0, kind: 'study', type: 'all', small: 4, lessonLimit: 4, path: true, leg: n + 1, missed: 0, held: parked };
    openSheet();
  }
  function readScene() {   // a scene that was unlocked but not read yet
    if (session || parked?.path || progressGate() || !unread()) return;
    session = { queue: [{ type: 'story', mode: 'play', at: 0 }], i: 0, revealed: false, done: 0, kind: 'study', type: 'all', small: 4, path: true, scene: true, missed: 0, held: parked };
    openSheet();
  }
  // A recall card you missed is "stolen": it joins the boss fight, where you can win it back (no second grade today).
  function missed(it) {
    if (it.type !== 'vocab') return;
    const boss = session.queue.find((q, j) => j > session.i && q.type === 'boss'), key = keyOf('vocab', it.x);
    if (boss && !boss.keys.includes(key) && boss.max < 11) { boss.keys.push(key); boss.hp++; boss.max++; }
  }

  // ---------- screens ----------
  const mine = it => ['match', 'boss', 'story'].includes(it?.type);
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function draw(it, frame) {
    clearInterval(clock);
    if (it.type === 'match') return drawMatch(it, frame);
    if (it.type === 'boss') return drawBoss(it, frame);
    return drawStory(it, frame);
  }
  const secs = ms => (ms / 1000).toFixed(1);
  function drawMatch(it, frame) {
    const done = it.ok.length === it.keys.length, best = data().best[it.by];
    it.t0 = Date.now() - it.ms;
    const tile = (side, i) => { const v = wordOf(it.keys[i]), got = it.ok.includes(i), sel = it.sel && it.sel[0] === side && it.sel[1] === i;
      const text = side === 'l' ? '' : it.by === 'r' ? v.r : short(v);
      return `<button class="tile${got ? ' got' : ''}${got && it.pop === i ? ' pop' : ''}${text.length > 26 ? ' long' : ''}${sel ? ' sel' : ''}" data-tile="${side}${i}" ${got ? 'disabled' : ''} ${side === 'l' || it.by === 'r' ? 'lang="ja"' : ''}><span>${side === 'l' ? front(v) : esc(text)}</span></button>`; };
    const combo = it.combo > 1 && !done ? `<b class="combo">${it.combo} in a row</b>` : '';
    if (done) drawnItem = null;   // the result starts at the top
    frame(`<div class="eyebrow">Speed match</div>
      <h2>${done ? `${secs(it.ms)} seconds${it.record ? ' · new best!' : ''}` : it.by === 'r' ? 'Match each word to its reading' : 'Match each word to its meaning'}</h2>
      ${done ? '' : `<div class="match-top"><span id="match-clock">${secs(it.ms)} s</span>${combo}<span>${best ? `Best ${secs(best)} s` : 'Set your first time'}</span></div>`}
      ${done ? `<div class="match-list">${it.keys.map((k, i) => { const v = wordOf(k); return `<div><b lang="ja">${furiHtml(v.w, v.r)}</b><span>${esc(short(v))}</span>${it.miss.includes(i) ? '<small>comes back in a moment</small>' : '<small>✓</small>'}</div>`; }).join('')}</div>`
        : `<div class="tiles"><div>${it.left.map(i => tile('l', i)).join('')}</div><div>${it.right.map(i => tile('r', i)).join('')}</div></div>`}`,
      done ? '<div class="row one"><button class="ans next" id="game-next">Continue</button></div>' : '');
    if (!done) clock = setInterval(() => { const el = document.getElementById('match-clock'); if (!el || document.hidden) return el || clearInterval(clock); el.textContent = secs(Date.now() - it.t0) + ' s'; }, 100);
  }
  function tapTile(code) {
    const it = session?.queue[session.i], side = code[0], i = +code.slice(1);
    if (it?.type !== 'match' || it.ok.includes(i) || !(i < it.keys.length)) return;
    if (!it.sel || it.sel[0] === side) { it.sel = it.sel && it.sel[1] === i ? null : [side, i]; it.ms = Date.now() - it.t0; it.pop = null; return renderSession(); }
    const word = side === 'l' ? i : it.sel[1], other = side === 'l' ? it.sel[1] : i;
    it.ms = Date.now() - it.t0; it.sel = null; it.pop = word === other ? word : null;
    if (!fresh()) return;
    if (word === other) {
      it.ok.push(word); it.combo = (it.combo || 0) + 1;
      if (!it.miss.includes(word)) credit(it.keys[word], true, it.by, it.ms - (it.last || 0));
      it.last = it.ms;
      if (it.ok.length === it.keys.length) {
        const best = data().best[it.by];
        if (it.keys.length === 5 && !it.miss.length && (!best || it.ms < best)) { data().best[it.by] = it.ms; it.record = !!best; }
        // A pair you mixed up is asked again, from memory: that answer is the one that counts.
        it.miss.filter(j => canGrade(it.keys[j])).forEach(j => insertLater(RailPath.practiceCard('vocab', wordOf(it.keys[j])), 1));
      }
      saveData();
      return renderSession();
    }
    // Wrong pair: the word you were looking at is the one to practise.
    if (!it.miss.includes(word)) it.miss.push(word);
    it.combo = 0; it.last = it.ms;
    saveSession();
    renderSession();
    for (const c of ['l' + word, 'r' + other]) document.querySelector(`[data-tile="${c}"]`)?.classList.add('bad');
  }

  const BOSSES = { 1: ['すみまる', 'Sumimaru, the ink ghost'], 2: ['かさじい', 'Kasajii, the old umbrella'], 3: ['よるぎつね', 'Yorugitsune, the night fox'] };
  function ask(it) {   // the question on screen, made once so a redraw or a resume shows the same one
    const key = it.keys[0], v = wordOf(key);
    if (it.q?.key === key) return it.q;
    let by = vform(v) === 'kanji' && (it.max + it.keys.length) % 2 ? 'r' : 'm', wrong = null;
    if (by === 'r') { wrong = readingTraps(v.r, v.w); if (!wrong) by = 'm'; }
    if (by === 'm') {
      wrong = [];
      // Verbs against verbs, nouns against nouns: the shape of the answer shouldn't give it away.
      const verb = w => /^to /.test(short(w)), pool = shuffle(studiedWords()), like = pool.filter(o => verb(o) === verb(v));
      for (const o of [...like, ...pool]) { if (!clash(o, v) && !wrong.some(x => clash(x, o))) wrong.push(o); if (wrong.length === 3) break; }
      wrong = wrong.map(short);
    }
    const right = by === 'r' ? v.r : short(v);
    it.q = { key, by, right, opts: shuffle([right, ...wrong]), t0: Date.now() };
    return it.q;
  }
  function drawBoss(it, frame) {
    const [jp, en] = BOSSES[it.boss] || BOSSES[1], over = it.chosen == null && (it.hp <= 0 || it.hearts <= 0 || !it.keys.length);   // the last answer is shown first
    const scene = cls => `<div class="boss ${cls}"><img src="images/story/boss${it.boss}.jpg" alt="${esc(en)}"><div><b lang="ja">${esc(jp)}</b><small>${esc(en)}</small>
      <div class="boss-hp" role="progressbar" aria-label="Words left to win back" aria-valuemin="0" aria-valuemax="${it.max}" aria-valuenow="${it.hp}"><i style="width:${it.hp / it.max * 100}%"></i></div>
      <span class="hearts" aria-label="${it.hearts} hearts left">${'♥'.repeat(it.hearts)}<i>${'♥'.repeat(5 - it.hearts)}</i></span></div></div>`;
    if (over) {
      const won = it.hp <= 0;
      if (!it.closed) { it.closed = true; if (won) data().won++; saveData(); }
      return frame(`${scene(won ? 'down' : '')}<h2>${won ? 'You won your words back!' : `${esc(en.split(',')[0])} got away`}</h2>
        <p>${won ? `${it.max} words are yours again.${it.miss.length ? ' The ones you missed come back tomorrow.' : ' Not one miss.'}` : `You saved ${it.max - it.hp} of ${it.max} words. The others come back in your next sessions.`}</p>
        ${it.miss.length ? `<div class="match-list">${it.miss.map(k => { const v = wordOf(k); return `<div><b lang="ja">${furiHtml(v.w, v.r)}</b><span>${esc(short(v))}</span></div>`; }).join('')}</div>` : ''}`,
        '<div class="row one"><button class="ans next" id="game-next">Continue</button></div>');
    }
    const q = ask(it), v = wordOf(q.key), shown = it.chosen != null, ok = shown && q.opts[it.chosen] === q.right;
    frame(`${scene(shown ? (ok ? 'hit' : 'laugh') : '')}
      <div class="rail-glyph boss-word" lang="ja" style="--letters:${Math.max(3, Math.min(9, [...v.w].length))}">${shown ? furiHtml(v.w, v.r) : q.by === 'r' ? esc(v.w) : front(v)}</div>
      <p>${shown ? `<span lang="ja">${esc(v.r)}</span> · <b>${esc(short(v))}</b>` : it.again.includes(q.key) ? 'One more try: win it back!' : q.by === 'r' ? 'How do you read it?' : 'What does it mean?'}</p>
      <div class="boss-opts">${q.opts.map((o, i) => `<button class="tile${shown ? (o === q.right ? ' got' : i === it.chosen ? ' bad' : '') : ''}" data-boss="${i}" ${shown ? 'disabled' : ''} ${q.by === 'r' ? 'lang="ja"' : ''}><span>${esc(o)}</span></button>`).join('')}</div>
      ${shown && !ok ? RailPath.hookFor({ type: 'vocab', x: v }) : ''}`,
      shown ? `<div class="row one"><button class="ans ${ok ? 'good' : 'again'}" id="boss-next">${ok ? 'Hit! · next' : it.hearts > 0 ? 'It comes back at the end · next' : 'Next'}</button></div>` : '');
  }
  function strike(i) {
    const it = session?.queue[session.i];
    if (it?.type !== 'boss' || it.chosen != null || !it.q || !(i >= 0 && i < it.q.opts.length)) return;
    if (!fresh()) return;
    const ok = it.q.opts[i] === it.q.right, key = it.q.key;
    it.chosen = i;
    // The first answer is the one that counts; winning a word back later doesn't change its schedule.
    if (!it.again.includes(key)) credit(key, ok, it.q.by, Math.min(90000, Date.now() - it.q.t0));
    if (ok) it.hp--; else { it.hearts--; if (!it.miss.includes(key)) it.miss.push(key); }
    saveData();
    renderSession();
  }
  function strikeNext() {
    const it = session?.queue[session.i];
    if (it?.type !== 'boss' || it.chosen == null) return;
    const key = it.keys.shift();
    if (it.q.opts[it.chosen] !== it.q.right) { it.keys.push(key); if (!it.again.includes(key)) it.again.push(key); }
    it.chosen = null; it.q = null; drawnItem = null;   // the next word starts at the top
    renderSession();
  }

  // ---------- story ----------
  const shows = when => !when || Object.entries(when).every(([id, p]) => (data().picks[id]?.[0] ?? 0) === p);
  // The scene as this reader sees it: earlier choices decide some lines, this one's choice the rest.
  function script(s) {
    const pick = data().picks[s.id]?.[0], before = s.lines.filter(l => shows(l[3]));
    return pick == null ? [...before, 'ask'] : [...before, { pick }, ...s.choices[pick].lines, ...s.end];
  }
  const voiceOn = () => { try { return localStorage.getItem('kanji_srs_voice') === '1'; } catch { return false; } };
  function lineHtml(l, isNew) {
    const who = story.who[l[0]];
    return `<div class="line ${who ? l[0] === 'me' ? 'me' : 'said' : 'told'}${isNew ? ' new' : ''}">${who ? `<small><span lang="ja">${esc(who[0])}</span> · ${esc(who[1])}</small>` : ''}
      <p lang="ja">${glossHtml(l[1])} ${sayBtn(l[1])}</p><p class="line-en">${esc(l[2])}</p></div>`;
  }
  const pickHtml = (s, p) => `<div class="line picked"><small>You chose</small><p lang="ja">${glossHtml(s.choices[p].ja)}</p><p class="line-en">${esc(s.choices[p].en)}</p></div>`;
  const chapter = s => { const n = scenes().filter(x => x.ch === s.ch).indexOf(s) + 1; return `Chapter ${s.ch} · scene ${n}`; };
  function drawStory(it, frame) {
    if (it.leg && !it.counted) {   // the games are done: the session counts now, even if you read the scene later
      it.counted = true;
      data().days[today()] = legs() + 1;
      NightState.current().trip = Math.max(0, ...Object.values(appData.night.days).map(d => d.trip || 0)) + 1;
      saveData(); saveSession();
    }
    if (!story) return frame('<p>Opening the next scene…</p>', '<div class="row one"><button class="ans skip" id="game-next">Skip the scene for now</button></div>');
    if (it.leg && !it.unlocked) {
      it.unlocked = true;
      const s = unread() ? null : upcoming();
      if (s) data().got[s.id] = today();
      saveData(); saveSession();
    }
    const s = it.id ? byId(it.id) : unread();
    if (!s) { session.i++; return renderSession(); }
    it.id = s.id;
    const lines = script(s), at = Math.min(it.at, lines.length - 1), cur = lines[at], asking = cur === 'ask', last = !asking && at === lines.length - 1;
    if (last && !data().read[s.id]) { data().read[s.id] = today(); saveData(); }
    frame(`<div class="story-scene${it.en ? ' en' : ''}"><div class="eyebrow">${chapter(s)}</div><h2 lang="ja">${glossHtml(s.t)}</h2>
      <img class="story-art" src="images/story/${s.id}.jpg" alt="${esc(s.en)}" onerror="this.hidden=true">
      <div class="story-tools"><button class="small-btn" id="story-en" aria-pressed="${!!it.en}">${it.en ? 'Hide English' : 'Show English'}</button>
        <button class="small-btn" id="story-voice" aria-pressed="${voiceOn()}">${voiceOn() ? '🔊 Reads aloud' : '🔈 Read aloud'}</button></div>
      <div class="lines">${lines.slice(0, at + 1).map((l, j) => l === 'ask' ? '' : l.pick != null ? pickHtml(s, l.pick) : lineHtml(l, j === at)).join('')}</div>
      ${asking ? `<div class="story-ask"><b>${esc(s.ask)}</b>${s.choices.map((c, i) => `<div class="story-pick"><button class="tile" data-path="${i}" lang="ja"><span>${plainFuri(c.ja)}</span></button><span class="line-en">${esc(c.en)}</span></div>`).join('')}</div>` : ''}
      ${last ? `<p class="story-more" lang="ja">つづく</p>` : ''}</div>`,
      asking ? '' : `<div class="row one"><button class="ans next" id="${last ? 'game-next' : 'story-next'}">${last ? 'To be continued…' : 'Next'}</button></div>`);
    const el = document.querySelector('.line.new') || document.querySelector('.story-ask');
    if (at > 0 && el) (asking ? document.querySelector('.story-ask') : el).scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' });
    if (it.spoken !== at && Array.isArray(cur)) { it.spoken = at; if (voiceOn()) autoSpeak(cur[1]); }
  }
  // Furigana without tap meanings: for text inside a button.
  function plainFuri(t) {
    let html = '', pos = 0;
    for (const [start, len, r] of GL[t] || []) { if (start < pos) continue; html += esc(t.slice(pos, start)) + furiHtml(t.slice(start, start + len), r); pos = start + len; }
    return html + esc(t.slice(pos));
  }
  function choose(p) {
    const it = session?.queue[session.i], s = it?.type === 'story' && byId(it.id);
    if (!s || (p !== 0 && p !== 1) || data().picks[s.id]) return;
    data().picks[s.id] = [p, Date.now()];
    it.at++;   // your choice stays on screen, with the first line it leads to
    saveData();
    renderSession();
  }
  // The scenes read so far, with the choices made: More → Story so far.
  function open(id) {
    const read = scenes().filter(s => data().read[s.id]), s = id && byId(id);
    if (!read.length) return;
    $('modal-body').innerHTML = `<div class="stack story-log"><div class="row-wrap" style="justify-content:space-between"><h2 lang="ja">${esc(s ? s.t : story.title)}</h2>
      <button class="small-btn" id="${s ? 'go-story' : 'modal-close'}">${s ? '‹ All scenes' : 'Close'}</button></div>
      ${s ? `<img class="story-art" src="images/story/${s.id}.jpg" alt="${esc(s.en)}"><div class="story-scene en"><div class="lines">${script(s).map(l => l === 'ask' ? '' : l.pick != null ? pickHtml(s, l.pick) : lineHtml(l)).join('')}</div></div>`
        : `<p class="muted">${esc(story.en)} · ${read.length} of ${scenes().length} scenes</p>${read.map(x => `<button class="btn story-row" data-story="${x.id}"><img src="images/story/${x.id}.jpg" alt="" loading="lazy"><span class="label"><b lang="ja">${plainFuri(x.t)}</b><small>${chapter(x)} · ${esc(x.en)}</small></span><span aria-hidden="true">→</span></button>`).join('')}`}</div>`;
    $('modal').hidden = false; $('modal').scrollTop = 0;
  }

  // ---------- clicks ----------
  function click(t) {
    if (t.dataset.tile) return tapTile(t.dataset.tile), true;
    if (t.dataset.boss) return strike(+t.dataset.boss), true;
    if (t.dataset.path) return choose(+t.dataset.path), true;
    if (t.dataset.story) return open(t.dataset.story), true;
    const it = session?.queue[session.i];
    switch (t.id) {
      case 'leg-start': case 'leg-again': if (session) closeSheet(); return start(), true;
      case 'scene-start': return readScene(), true;
      case 'go-story': return open(), true;
      case 'game-next': if (mine(it)) next(); return true;
      case 'boss-next': return strikeNext(), true;
      case 'story-next': if (it?.type === 'story') { it.at++; stopAudio(); renderSession(); } return true;
      case 'story-en': if (it?.type === 'story') { it.en = !it.en; const y = $('sheet').scrollTop; renderSession(); $('sheet').scrollTop = y; } return true;
      case 'story-voice': try { localStorage.setItem('kanji_srs_voice', voiceOn() ? '0' : '1'); } catch { /* private window */ }
        if (it?.type === 'story') { if (voiceOn()) it.spoken = null; else stopAudio(); const y = $('sheet').scrollTop; renderSession(); $('sheet').scrollTop = y; } return true;
    }
    return false;
  }

  // ---------- home and end of session ----------
  const dots = (n = legs()) => `<div class="leg-dots" role="img" aria-label="${Math.min(n, goal())} of ${goal()} sessions done today">${Array.from({ length: Math.max(goal(), n) }, (_, i) => `<i class="${i < n ? 'done' : i === n ? 'next' : ''}">${i < n ? '✓' : i + 1}</i>`).join('')}</div>`;
  const teaser = () => { const s = lastRead(); if (!s) return ''; const l = script(s).at(-1); return Array.isArray(l) ? glossHtml(l[1]) : ''; };
  function away() {   // days since the last study day, today not counted
    const days = [...Object.keys(appData.history), ...Object.keys(data().days)].filter(d => d < today()).sort();
    return days.length ? daysBetween(days.at(-1), today()) : 0;
  }
  function finish(frame) {
    clearInterval(clock);
    if (session.scene) return frame(`<div class="eyebrow">Story</div><h2>Next scene: one session away</h2>${dots()}`, '<div class="row one"><button class="ans next" id="s-finish">Back to today</button></div>', true);
    const won = appData.settings.showJourney && typeof Rally === 'object' ? Rally.check() : [];
    if (won.length) saveData();
    const n = legs(), g = goal(), full = n >= g, next = upcoming(), t = session.tally;
    const boss = session.history?.find(x => x.type === 'boss');
    frame(`<div class="eyebrow">Session ${n} complete</div>
      ${won.length ? Rally.won(won) : `<h2>${full ? 'That’s today done' : n === 1 ? 'One session down' : 'Nicely played'}</h2>`}
      ${dots(n)}
      <div class="leg-sum"><div><b>${session.done}</b><small>answers</small></div>${t?.n ? `<div><b>${Math.round(t.ok / t.n * 100)}%</b><small>right in games</small></div>` : ''}${boss ? `<div><b>${boss.max - boss.hp}/${boss.max}</b><small>words won back</small></div>` : ''}</div>
      ${next ? `<p>Next scene: <b lang="ja">${plainFuri(next.t)}</b></p>` : scenes().length ? '<p>You’ve reached the end of this part of the story. Your sessions go on; new scenes are added in an update.</p>' : ''}
      <p role="status">${!storageOk ? 'Storage unavailable. Back up from More.' : full ? 'You can stop here. Anything more is a bonus.' : `You can stop here: today counts. ${g - n} more for the full day.`}</p>`,
      full ? '<div class="row two"><button class="ans skip" id="leg-again">One more</button><button class="ans next" id="s-finish">Done for today</button></div>'
        : `<div class="row two"><button class="ans skip" id="s-finish">Stop for now</button><button class="ans next" id="leg-again">Session ${n + 1}</button></div>`, true);
  }
  function home(rally, quiet, message) {
    const paused = parked?.path, n = legs(), g = goal(), full = n >= g, waiting = unread(), next = waiting || upcoming(), gap = away();
    const picture = next || lastRead(), recap = teaser(), trip = !!appData.night.days[today()]?.trip;
    const title = paused ? 'Pick up where you left off' : waiting ? 'Your next scene is ready' : full ? 'Today is done ✓' : gap >= 3 && !n && !trip ? 'Welcome back' : `Session ${n + 1} of ${g}`;
    const sub = paused ? (parked.leg ? `Session ${parked.leg} is waiting, saved where you stopped.` : 'Your trip is saved where you stopped.') : waiting ? 'You unlocked it in your last session.'
      : full ? 'You can stop here. Anything more is a bonus.' : trip && !n ? 'Today already counts. A session unlocks the next scene.' : 'About 15 min · games, new words, then the story.';
    const cta = paused ? ['go-resume', 'Continue'] : waiting ? ['scene-start', 'Read the scene'] : ['leg-start', full ? 'One more session' : n ? `Start session ${n + 1}` : 'Start'];
    return `<section class="rail-home" lang="en">
      <header><b><span lang="ja">旅</span> Kanji</b><button id="path-more">More <span aria-hidden="true">···</span></button></header>
      <div class="rail-body">
        ${picture ? `<div class="quest-art"><img src="images/story/${picture.id}.jpg" alt=""><div><small>${next ? chapter(next) : 'Story so far'}</small><b lang="ja">${plainFuri(picture.t)}</b></div></div>` : ''}
        ${recap && next ? `<p class="quest-recap"><small>Last time</small><span lang="ja">${recap}</span></p>` : ''}
        <div class="rail-start"><h1>${title}</h1><p>${sub}</p>${dots()}</div>
        <button id="${cta[0]}" class="rail-cta">${cta[1]} <span aria-hidden="true">→</span></button>
        ${paused ? '' : `<button class="rail-one" id="study-now">Short on time? Study now for 2 min</button>`}
        ${parked && !paused ? '<button class="rail-one" id="go-resume">Resume previous session</button>' : ''}
        ${rally}${quiet}
      </div>
      <small id="sync-line" role="status">${message}</small>
    </section>`;
  }
  return { blank, merge, load, start, draw, mine, missed, click, home, finish, open, dots, legs, goal, build, script, canGrade, short, get story() { return story; }, get read() { return scenes().filter(s => data().read[s.id]).length; } };
})();
