'use strict';

// The daily sessions: about 15 minutes of games on the same cards as everything else, ending with the next scene of
// a story (data/story.json, tools/gen_story.py). Three a day is the goal; each is complete on its own.
//
// Progress rules: a card is graded at most once a day, here as anywhere (canGrade); a game only ever adds a review to
// a card through schedule(), like the plain cards do. Story and session records live in appData.quest: only added to,
// merged across devices by merge().
const Quest = (() => {
  const GOAL = 3;
  let story = null, team = null, clock = 0;
  const blank = () => ({ days: {}, got: {}, read: {}, picks: {}, best: {}, won: 0, guess: {}, found: {}, opened: {}, check: {}, hooks: {}, fights: {}, forgot: {}, looks: {}, met: {}, mix: {}, fam: {} });
  const validDay = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d);
  // Every device's copy counts: most sessions per day, each scene's earliest date, the first choice made, the best time.
  function merge(...copies) {
    const n = blank();
    for (const q of copies) {
      if (!q || typeof q !== 'object') continue;
      for (const [d, k] of Object.entries(q.days || {})) if (validDay(d) && Number.isInteger(k) && k > 0) n.days[d] = Math.max(n.days[d] || 0, Math.min(k, 99));
      for (const f of ['got', 'read', 'found', 'opened']) for (const [id, d] of Object.entries(q[f] || {})) if (validDay(d) && (!n[f][id] || d < n[f][id])) n[f][id] = d;
      for (const [f, max] of [['picks', 2], ['guess', 2], ['check', 1]]) for (const [id, p] of Object.entries(q[f] || {})) {   // the first choice made counts
        if (!Array.isArray(p) || !Number.isInteger(p[0]) || p[0] < 0 || p[0] > max || !Number.isFinite(p[1])) continue;
        const o = n[f][id];
        if (!o || p[1] < o[1] || (p[1] === o[1] && p[0] < o[0])) n[f][id] = [p[0], p[1]];
      }
      for (const [k, h] of Object.entries(q.hooks || {})) if (Array.isArray(h) && typeof h[0] === 'string' && Number.isFinite(h[1]) && !(n.hooks[k]?.[1] >= h[1])) n.hooks[k] = [h[0].slice(0, 300), h[1]];   // your own hooks: the latest wording
      for (const [k, ds] of Object.entries(q.fights || {})) if (Array.isArray(ds)) { const all = [...new Set([...(n.fights[k] || []), ...ds.filter(d => validDay(d) && d > addDays(today(), -7))])].sort().slice(-3); if (all.length) n.fights[k] = all; }
      // What you checked before deciding: the copy that checked more counts.
      for (const [id, l] of Object.entries(q.looks || {})) if (Array.isArray(l) && Array.isArray(l[0]) && l[0].every(x => typeof x === 'string') && Number.isFinite(l[1])) { const o = n.looks[id]; if (!o || l[0].length > o[0].length || (l[0].length === o[0].length && l[1] < o[1])) n.looks[id] = [l[0].slice(0, 6), l[1]]; }
      for (const [k, d] of Object.entries(q.forgot || {})) if (validDay(d) && d > addDays(today(), -14) && !(n.forgot[k] >= d)) n.forgot[k] = d;   // words you said you had forgotten
      for (const f of ['mix', 'fam']) for (const [k, r] of Object.entries(q[f] || {})) if (Array.isArray(r) && Number.isInteger(r[0]) && r[0] > 0 && Number.isInteger(r[1]) && validDay(r[2])) { const o = n[f][k]; if (!o || r[0] > o[0] || (r[0] === o[0] && r[2] > o[2])) n[f][k] = [r[0], Math.max(0, Math.min(r[1], 4)), r[2]]; }   // pairs and families told apart: more rounds count
      for (const [w, d] of Object.entries(q.met || {})) if (validDay(d) && (!n.met[w] || d < n.met[w])) n.met[w] = d;   // words first met before a scene
      for (const [k, s] of Object.entries(q.best || {})) if (Number.isFinite(s) && s > 0) n.best[k] = Math.min(n.best[k] || Infinity, s);
      if (Number.isInteger(q.won)) n.won = Math.max(n.won, q.won);
    }
    return n;
  }
  const data = () => appData.quest ||= blank();
  // Two stories: the data team (data/team.json, the default) and the train (data/story.json). Each keeps its own place.
  // The one you follow comes first; when it is finished, the sessions go on with the other.
  const following = () => team && appData.settings.story !== 'train' ? 'team' : 'train';
  const seriesOf = s => team?.scenes.includes(s) ? team : story;
  const bothStories = () => [team, story].filter(Boolean);
  const byId = id => bothStories().flatMap(x => x.scenes).find(s => s.id === id);
  function current() {
    const [a, b] = following() === 'team' ? [team, story] : [story, team], open = x => x?.scenes.some(s => !data().read[s.id]);
    return (open(a) || !open(b) ? a : b) || a || b;
  }
  const scenes = () => current()?.scenes || [];
  const legs = (d = today()) => data().days[d] || 0;
  const played = () => Object.values(data().days).reduce((a, b) => a + b, 0);   // sessions ever
  const goal = () => [1, 2, 3].includes(appData.settings.legGoal) ? appData.settings.legGoal : GOAL;
  const unread = () => scenes().find(s => data().got[s.id] && !data().read[s.id]) || null;   // unlocked, not read yet
  const upcoming = () => scenes().find(s => !data().got[s.id] && !data().read[s.id]) || null;
  const lastRead = () => scenes().filter(s => data().read[s.id]).at(-1) || null;
  const loadNear = x => { if (x && !Array.isArray(x)) NEAR = x; };
  function loadTeam(x) {
    if (!x || !Array.isArray(x.scenes)) return;
    team = x; Object.assign(GL, x.gl || {});
  }
  function load(x) {
    if (!x || !Array.isArray(x.scenes)) return;
    story = x;
    Object.assign(GL, x.gl || {});
    if (session?.queue[session.i]?.type === 'story') renderSession();
  }

  // ---------- things to look forward to ----------
  // A guess about the next scene: asked when a session ends, answered only by reading on.
  const seed = t => [...t].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const options = s => [0, 1, 2].sort((a, b) => seed(s.id + a + 'x') % 97 - seed(s.id + b + 'x') % 97);   // answer 0 is the true one
  const guessed = s => data().guess[s.id]?.[0];
  function guessHtml(s) {
    if (!s?.guess) return '';
    const g = guessed(s);
    return `<div class="guess"><small>What do you think?</small><b>${esc(s.guess[0])}</b>
      ${g == null ? options(s).map(i => `<button class="tile" data-guess="${s.id}:${i}"><span>${esc(s.guess[1][i])}</span></button>`).join('') : `<p>Your guess: <b>${esc(s.guess[1][g])}</b><br>The next scene will tell.</p>`}</div>`;
  }
  function verdict(s) {
    const g = guessed(s);
    if (g == null || !s.guess) return '';
    const done = seriesOf(s).scenes.filter(x => x.guess && data().read[x.id] && guessed(x) != null), right = done.filter(x => guessed(x) === 0).length;
    return `<div class="guess ${g === 0 ? 'right' : ''}"><small>${esc(s.guess[0])}</small><b>${g === 0 ? 'You saw it coming!' : 'It fooled you!'}</b><p>${g === 0 ? '' : `You guessed: ${esc(s.guess[1][g])}.<br>The truth: `}${esc(s.guess[1][0])}.</p><small>Detective score: ${right} of ${done.length}</small></div>`;
  }
  // Lost objects: one in the box after every boss, won or lost (a prize for a perfect fight would pay you to fool
  // yourself, since you are the judge). Which one is a surprise.
  // Three from the same person open a secret letter, once you know them well enough (the scene in "after").
  const sets = () => story?.finds || [];
  const itemsOf = f => f.items.map((x, i) => ({ ...x, id: f.id + i, f, at: sets().slice(0, sets().indexOf(f)).reduce((a, y) => a + y.items.length, 0) + i }));
  const allItems = () => sets().flatMap(itemsOf);
  const has = x => !!data().found[x.id];
  const full = f => itemsOf(f).every(has);
  const letterReady = () => sets().find(f => full(f) && data().read[f.after] && !data().opened[f.id]) || null;
  const met = f => f.start === 's01' || !!data().read[f.start] || !!data().got[f.start];   // people the reader hasn't met yet stay out of sight
  function find() {
    const left = allItems().filter(x => !has(x) && met(x.f));
    if (!left.length) return null;
    // People whose letter is close to opening come up a little more often; the stranger's things are rare.
    const w = x => x.f.id === 'x' ? 0.5 : 1 + itemsOf(x.f).filter(has).length;
    let roll = Math.random() * left.reduce((a, x) => a + w(x), 0);
    return left.find(x => (roll -= w(x)) < 0) || left[0];
  }
  const objectHtml = (x, big) => `<i class="object${big ? ' big' : ''}" style="background-position:${x.at % 6 * 20}% ${Math.floor(x.at / 6) / Math.max(1, Math.ceil(allItems().length / 6) - 1) * 100}%" role="img" aria-label="${esc(x.en)}"></i>`;
  const setHtml = f => { const n = itemsOf(f).filter(has).length, c = byId(f.after);
    return `<div class="set-dots" aria-label="${n} of 3">${itemsOf(f).map(x => has(x) ? objectHtml(x) : '<i class="object none">?</i>').join('')}</div>
      <small>${n < 3 ? `${3 - n} more open${n === 2 ? 's' : ''} a secret letter from <b lang="ja">${esc(f.owner)}</b>` : data().read[f.after] ? 'All three: the letter is open!' : `All three! The letter is sealed until chapter ${c.ch}.`}</small>`; };
  const itemHtml = x => `<div class="${enBox(x.ja)}"><h2 lang="ja">${glossHtml(x.ja)} ${enBtn(x.ja)}</h2><p class="line-en">${esc(x.en)}</p></div><div class="find-note">${phrase(...x.note)}</div>`;
  // While you follow the data team, a boss leaves one message of a deleted chat instead: eight of them, in any order.
  const chatLeft = () => following() === 'team' ? team.chat.lines.map((_, i) => 'log' + i).filter(id => !data().found[id]) : [];
  const chatGot = () => team ? team.chat.lines.filter((_, i) => data().found['log' + i]).length : 0;
  const chatHtml = fresh => `<div class="chat-log">${team.chat.lines.map(([at, who, ja, en], i) => data().found['log' + i]
    ? `<div class="msg ${who === 'A' ? 'a' : 'b'}${(fresh || []).includes('log' + i) ? ' new' : ''}"><small>${at} · ${who}</small>${phrase(ja, en)}</div>`
    : `<div class="msg gone ${who === 'A' ? 'a' : 'b'}"><small>${at} · ${who}</small><p aria-label="deleted">${'█'.repeat(Math.min(12, Math.ceil(ja.length / 2)))}</p></div>`).join('')}</div>`;
  function openChat() {
    if (!team) return;
    subs.clear();
    $('modal-body').innerHTML = `<div class="stack story-log"><div class="row-wrap" style="justify-content:space-between"><h2 lang="ja">${plainFuri(team.chat.t)}</h2><button class="small-btn" id="modal-close">Close</button></div>
      <p class="muted">${chatGot() < team.chat.lines.length ? 'Every word thief you fight gives back one message.' : 'You have recovered the whole chat.'}</p><div class="story-scene">${chatHtml()}</div></div>`;
    $('modal').hidden = false; $('modal').scrollTop = 0;
  }
  function drawFind(it, frame) {
    const isChat = it.open ? it.open.some(id => id.startsWith('log')) : story && chatLeft().length;
    if (isChat && team) {
      if (!it.open) return frame(`<div class="eyebrow">Deleted data</div><h2>The thief dropped a file</h2><button class="find-file" id="find-open" aria-label="Recover the file"><span aria-hidden="true">01101<br>10010<br>01011</span></button><p>Tap to recover it.</p>`, '');
      const n = chatGot(), of = team.chat.lines.length;
      return frame(`<div class="eyebrow">Recovered · ${n} of ${of} messages</div><h2 lang="ja">${plainFuri(team.chat.t)}</h2><div class="story-scene">${chatHtml(it.open)}</div><p class="muted">${n < of ? 'Someone deleted this chat. Each boss gives back one more message.' : 'That is the whole chat. Who are A and B?'}</p>`,
        '<div class="row one"><button class="ans next" id="game-next">Continue</button></div>');
    }
    const next = '<div class="row one"><button class="ans next" id="game-next">Continue</button></div>';
    if (!story) return frame('<p>Something fell on the platform…</p>', next);
    if (!it.open) {
      if (!find()) { session.i++; return renderSession(); }
      return frame(`<div class="eyebrow">Lost and found</div><h2>Something was left behind</h2><button class="find-box" id="find-open" aria-label="Open the box"><span aria-hidden="true">?</span></button><p>Tap to open it.</p>`, '');
    }
    const got = it.open.map(id => allItems().find(x => x.id === id)).filter(Boolean);
    frame(`<div class="eyebrow">Lost and found · ${allItems().filter(has).length} of ${allItems().length}</div>${got.map(x => `<div class="find">${objectHtml(x, true)}${itemHtml(x)}${setHtml(x.f)}</div>`).join('')}`,
      letterReady() ? '<div class="row two"><button class="ans skip" id="game-next">Later</button><button class="ans next" id="letter-open">Read the letter</button></div>' : next);
  }
  function openBox() {
    const it = session?.queue[session.i];
    if (it?.type !== 'find' || it.open) return;
    if (!fresh()) return;
    it.open = [];
    for (let k = 0; k < (it.n || 1); k++) { const log = shuffle(chatLeft())[0]; if (log) { data().found[log] = today(); it.open.push(log); continue; } const x = find(); if (x) { data().found[x.id] = today(); it.open.push(x.id); } }
    drawnItem = null; saveData(); renderSession();
  }
  function openLetter(id) {
    const f = sets().find(x => x.id === (id || letterReady()?.id));
    if (!f || !full(f) || !data().read[f.after]) return;
    if (!data().opened[f.id]) { data().opened[f.id] = today(); saveData(); if (!session) render(); }
    $('modal-body').innerHTML = `<div class="stack story-log"><div class="row-wrap" style="justify-content:space-between"><h2 lang="ja">${plainFuri(f.t)}</h2><button class="small-btn" id="${session ? 'letter-close' : 'go-finds'}">${session ? 'Close' : '‹ Lost and found'}</button></div>
      <img class="story-art" src="images/story/letter-${f.id}.jpg" alt="${esc(f.ten)}"><div class="story-scene"><div class="lines">${f.lines.map(l => `<div class="line told">${phrase(l[1], l[2])}</div>`).join('')}</div></div></div>`;
    $('modal').hidden = false; $('modal').scrollTop = 0;
  }
  function openFinds() {
    if (!sets().length) return;
    $('modal-body').innerHTML = `<div class="stack story-log"><div class="row-wrap" style="justify-content:space-between"><h2>Lost and found · ${allItems().filter(has).length}/${allItems().length}</h2><button class="small-btn" id="modal-close">Close</button></div>
      ${data().won ? `<p><b>${data().won}</b> word thie${data().won === 1 ? 'f' : 'ves'} beaten.</p>` : ''}
      <p class="muted">Every boss fight leaves a box with one thing in it, won or lost. Three things from one person open a secret letter.</p>
      ${sets().filter(f => itemsOf(f).some(has) || (met(f) && f.id !== 'x')).map(f => `<div class="card find-set"><b lang="ja">${esc(f.owner)}</b> <small class="muted">${esc(f.en)}</small>${setHtml(f)}
        ${itemsOf(f).filter(has).map(x => `<details><summary><span lang="ja">${plainFuri(x.ja)}</span></summary>${itemHtml(x)}</details>`).join('')}
        ${full(f) && data().read[f.after] ? `<button class="btn" data-letter="${f.id}"><span class="label"><b>${data().opened[f.id] ? 'Read the letter again' : 'Open the secret letter'}</b><small>${esc(f.ten)}</small></span><span aria-hidden="true">→</span></button>` : ''}</div>`).join('')}
      ${sets().every(f => met(f)) ? '' : '<p class="muted">There are more people to meet. Their things turn up once you do.</p>'}</div>`;
    $('modal').hidden = false; $('modal').scrollTop = 0;
  }

  // ---------- grading ----------
  const cardOf = key => appData.cards[key];
  const canGrade = key => { const c = cardOf(key); return !!c && c.due <= today() && (!c.reps || c.lastReview !== today()); };
  const wordOf = key => BY_WORD[key.slice(2)];
  // One game answer on one word. by: 'recall' (said from memory, then checked) counts like any recall. 'm' and 'r' are
  // picked from options: that proves less, so the word comes back sooner, and it never teaches the scheduler how good
  // your memory is (schedule() leaves "game" choices out of the calibration).
  function credit(key, ok, by, ms, extra = {}) {
    if (!canGrade(key)) return;
    const x = wordOf(key), pick = by !== 'recall';
    const it = { type: 'vocab', x, mode: 'quiz', task: by === 'r' ? 'readOnly' : by === 'm' || by === 's' ? 'meaningOnly' : RailPath.practiceCard('vocab', x).task, rt: Math.round(ms), game: true, ...(pick ? { opts: [1] } : {}), ...extra };
    const hard = (cardOf(key).lapses || 0), g = ok && !it.hinted && !it.partial ? 3 : 1, event = recordAnswer(it, g, key);
    schedule(key, g, it, event);
    const c = cardOf(key), gap = daysBetween(today(), c.due);
    if (g > 1 && !pick) proud(key, hard);
    if (pick && ok && gap > 1) c.due = addDays(today(), Math.max(1, Math.round(gap * 0.7)));
    logReview(g > 1);
    session.done++;
    session.tally ||= { n: 0, ok: 0 };
    session.tally.n++; if (g > 1) session.tally.ok++;
  }
  // Remembered with the picture's help: no lapse and nothing gained, the card just comes back tomorrow for a try without it.
  function tomorrow(key, it) {
    const c = cardOf(key);
    if (!c || !canGrade(key)) return;
    recordAttempt({ ...it, hinted: true }, 2, key, { first: false, practice: true });
    c.due = addDays(today(), 1); c.lastReview = today();
    appData.history[today()] = (appData.history[today()] || 0) + 1;
  }
  // "Forgot this word?" on a verb-form question: nothing is graded (the question was about the form), the word is asked first
  // thing in the next day's session. True when it has a card to bring back.
  function forgot(key) {
    const c = cardOf(key);
    if (!c) return false;
    data().forgot[key] = today();
    if (c.due > addDays(today(), 1)) c.due = addDays(today(), 1);
    saveData();
    return true;
  }
  const lost = r => { const d = (data().forgot || {})[r.key]; return !!d && d < today() && (r.c.lastReview || '') <= d; };
  // A new card is asked once more, ungraded, just before the boss: the first forgetting happens within minutes.
  function still(it) {
    const at = session.queue.findIndex((q, j) => j > session.i && ['boss', 'find', 'story'].includes(q.type));
    if (at > 0) session.queue.splice(at, 0, { ...RailPath.practiceCard(it.type, it.x), still: true, practiceOnly: true, again: true });
  }
  // Your own words for a card whose hook isn't working. Shown above the old hook, which stays.
  function ownHook(key, c) {
    const h = data().hooks[key]?.[0], can = (c?.lapses || 0) >= 5 || h;
    return `${h ? `<div class="own-hook"><small>Your hook</small>${esc(h)}</div>` : ''}${can ? `<button class="small-btn own-edit" data-hook="${esc(key)}">${h ? 'Change my hook' : `Missed ${c.lapses} times. Write my own hook`}</button>` : ''}`;
  }
  function editHook(key) {
    const v = key.startsWith('v:') ? wordOf(key) : null;
    $('modal-body').innerHTML = `<div class="stack"><div class="row-wrap" style="justify-content:space-between"><h2>Your own hook</h2><button class="small-btn" id="modal-close">Close</button></div>
      ${v ? `<p><b lang="ja" style="font-size:24px">${furiHtml(v.w, v.r)}</b> <span lang="ja">${esc(v.r)}</span> · ${esc(short(v))}</p>` : `<p lang="ja" style="font-size:24px">${esc(key.replace(/^[cg]:/, ''))}</p>`}
      <p class="muted">Something that sounds like it, doing what it means. The sillier the better; a person or place you know works well.</p>
      <textarea id="own-hook" rows="3" maxlength="300" lang="en" aria-label="Your hook">${esc(data().hooks[key]?.[0] || '')}</textarea><button class="btn primary" id="hook-save" data-key="${esc(key)}">Save</button></div>`;
    $('modal').hidden = false; $('own-hook').focus();
  }
  function saveHook(key) { data().hooks[key] = [$('own-hook').value.trim().slice(0, 300), Date.now()]; saveData(); $('modal').hidden = true; if (session) renderSession(); }
  // The session ends with the card of the hardest thing you remembered: naming the word alone does not make it stick.
  function proud(key, lapses) { if (lapses >= 3 && lapses > (session.proud?.n || 0)) session.proud = { key, n: lapses }; }
  function proudCard() {
    const { key, n } = session.proud || {}, type = !key ? '' : key.startsWith('v:') ? 'vocab' : key.startsWith('g:') ? 'grammar' : key.startsWith('c:') ? 'part' : 'kanji', x = key && lookup(type, key);
    if (!x) return '';
    const own = ownHook(key, cardOf(key)), mine = !!data().hooks[key]?.[0];
    return `<div class="eyebrow">Missed ${n} times · remembered today ✓</div>${lessonHtml({ type, x }, mine ? own : '')}${mine ? '' : own}`;
  }
  // Another tab may have moved on: take its answers in before grading. False: the page is about to reload.
  function fresh() { try { return readOtherTab() !== false; } catch { storageOk = false; return true; } }

  // ---------- what a card shows in a game ----------
  const front = v => vform(v) === 'kanji' ? esc(v.w) : soundFront(v);
  const short = v => {
    const m = v.m.replace(/\s*\([^()]*[\u3040-\u30ff\u4e00-\u9fff](?:[^()]|\([^()]*\))*\)/g, '').split(/[;/]/)[0].replace(/^\s*\([^)]*\)\s*/, '').replace(/\s*\((v\.[ti]\.|written expression)\)/g, '').trim() || v.m;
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
      if (out.some(o => by === 'r' ? o.x.r === r.x.r : clash(o.x, r.x) || (by === 's' && o.x.r === r.x.r))) continue;
      out.push(r);
      if (out.length === n) break;
    }
    if (out.length < 3) return null;
    const keys = out.map(r => r.key), idx = keys.map((_, i) => i);
    // One extra answer that belongs to no word: the last pair isn't free.
    const extra = shuffle(studiedWords()).find(v => (by === 'r' ? vform(v) === 'kanji' && v.r !== v.w && !out.some(o => o.x.r === v.r) : !out.some(o => clash(o.x, v) || (by === 's' && o.x.r === v.r))));
    return { rows: out, it: { type: 'match', mode: 'play', by, keys, extra: extra ? 'v:' + extra.w : null, left: shuffle(idx), right: shuffle(extra ? [...idx, idx.length] : idx), ok: [], miss: [], ms: 0 } };
  }
  // ---------- the hard match ----------
  // Words that are easy to mix up share a board: a kanji in common (会議, 会話), kanji that look alike (待つ, 持つ), close meanings
  // (data/near.json: to lend, to borrow) or close readings. Three words and six answers stay in play to the end: a solved
  // pair makes room for the next word, and the spare answers belong to a word still to come or to none, so the last pair
  // can't be had by exclusion. Two meanings that would both fit a word never meet ("too close" in near.json, and clash).
  let NEAR = {};
  const HARD = 8, SLOTS = 3, SPARE = 3, PENALTY = 2000;
  const KANJI = new Map(), kanjiOf = v => { if (!KANJI.has(v.w)) KANJI.set(v.w, [...new Set([...v.w].filter(c => isKanji(c) && c !== '々'))]); return KANJI.get(v.w); };
  const close = (a, b) => (NEAR[a.w]?.[0] || []).includes(b.w) || (NEAR[b.w]?.[0] || []).includes(a.w);
  const tooClose = (a, b) => clash(a, b) || (NEAR[a.w]?.[1] || []).includes(b.w) || (NEAR[b.w]?.[1] || []).includes(a.w);
  function apart(a, b) {   // how many kana differ (edit distance)
    const A = [...a], B = [...b]; let row = B.map((_, j) => j + 1);
    A.forEach((x, i) => { let d = i, left = i + 1; row = B.map((y, j) => { const c = Math.min(left + 1, row[j] + 1, d + (x === y ? 0 : 1)); d = row[j]; left = c; return c; }); });
    return row.at(-1) ?? A.length;
  }
  // by: 'm' kanji to meaning, 's' sound (hiragana, spoken when you tap it) to meaning. 'r', kanji to reading, is no longer built: it could be
  // won by spotting one sound, without knowing what the word means. Sessions saved with one still open.
  const fits = (a, b, by) => (by === 'm' || (a.r !== b.r && !(a.ar || []).includes(b.r) && !(b.ar || []).includes(a.r))) && (by === 'r' || !tooClose(a, b));   // both can be on one board
  function alike(a, b, by) {
    const A = kanjiOf(a), B = kanjiOf(b); let n = 0;
    if (A.some(k => B.includes(k))) n += 3;
    else if (A.some(k => peersOf(k).some(x => B.includes(x)))) n += 4;
    if (by !== 'r') { if (close(a, b)) n += 6; n += /^to /.test(short(a)) === /^to /.test(short(b)) ? 1 : -4; }   // a verb among nouns gives itself away
    if (by !== 'm') { const d = apart(a.r, b.r), len = Math.min(a.r.length, b.r.length); if (d <= 1 && len >= 3) n += 4; else if (d <= 2 && len >= 4) n += 3; else if (d === 1 && len === 2) n += 2; if ([...a.r].length === [...b.r].length) n += 1; }
    if (/[ぁ-ん]$/.test(a.w) === /[ぁ-ん]$/.test(b.w)) n += 1;   // the shape of the word gives nothing away
    return n;
  }
  function hardBoard(pool, by) {
    const ok = pool.filter(r => r.type === 'vocab' && vform(r.x) === 'kanji' && (by === 'm' || (r.x.r !== r.x.w && [...r.x.r].length > 1))).slice(0, 220);
    if (ok.length < 12) return null;
    const seen = new Map(), pair = (a, b) => { const k = a < b ? a * 1000 + b : b * 1000 + a; if (!seen.has(k)) seen.set(k, fits(ok[a].x, ok[b].x, by) ? alike(ok[a].x, ok[b].x, by) : -1); return seen.get(k); };
    // The easiest words (N5) are at most two of the eight. Three neighbours are enough: a board of two or three families
    // is harder than eight words of one kind (all the days of the week).
    const basic = r => r.x.jl === 'n5' || !r.x.jl, boards = [];
    for (let seed = 0; seed < Math.min(16, ok.length); seed++) {
      if (basic(ok[seed])) continue;
      const out = [seed]; let total = 0;
      while (out.length < HARD) {
        let top = -1, n = -1;
        for (let c = 0; c < ok.length; c++) {
          if (out.includes(c) || (basic(ok[c]) && out.filter(o => basic(ok[o])).length >= 2)) continue;
          const ks = out.map(o => pair(o, c)); if (ks.some(k => k < 0)) continue;
          const k = ks.sort((a, b) => b - a).slice(0, 3).reduce((a, b) => a + b, 0) - (basic(ok[c]) ? 2 : 0) + Math.random(); if (k > n) { n = k; top = c; }
        }
        if (top < 0) break;
        out.push(top); total += n;
      }
      if (out.length === HARD) boards.push({ out: out.map(o => ok[o]), total });
    }
    const best = boards.sort((a, b) => b.total - a.total)[Math.floor(Math.random() * Math.min(3, boards.length))];   // not always the very hardest: the boards vary
    if (!best) return null;
    const rows = shuffle(best.out), keys = rows.map(r => r.key), it = { type: 'match', mode: 'play', by, hard: true, keys, next: keys.map((_, i) => i).slice(SLOTS), decoys: [], left: shuffle(keys.map((_, i) => i).slice(0, SLOTS)), right: [], ok: [], miss: [], mix: {}, ms: 0 };
    it.right = shuffle([...it.left, ...it.next.slice(0, 2)]);   // two answers of words still to come, one made up
    while (it.right.length < SLOTS + SPARE) it.right.push(decoy(it));
    it.right = shuffle(it.right);
    return { rows: best.out, it };
  }
  const answerText = (it, j) => j < it.keys.length ? (it.by === 'r' ? wordOf(it.keys[j]).r : short(wordOf(it.keys[j]))) : it.decoys[j - it.keys.length].t;
  // A wrong answer made for one of the words on the board: the one that has none of its own yet.
  function decoy(it) {
    const open = it.keys.map((_, i) => i).filter(i => !it.ok.includes(i)).sort(() => Math.random() - 0.5), here = new Set([...it.right, ...it.keys.keys()].map(j => answerText(it, j)));
    const words = open.map(i => wordOf(it.keys[i])), add = d => (it.decoys.push(d), it.keys.length + it.decoys.length - 1);
    const live = it.right.filter(j => j >= it.keys.length).map(j => it.decoys[j - it.keys.length].of), shown = open.filter(i => it.left.includes(i));
    const of = shown.find(i => !live.includes(i)) ?? shown[0] ?? open[0], target = wordOf(it.keys[of]);
    if (it.by === 'r' && Math.random() < 0.6) { const t = (readingTraps(target.r, target.w) || []).find(x => !here.has(x) && words.every(w => w.r !== x && !(w.ar || []).includes(x))); if (t) return add({ t, of }); }
    let top = null, n = -1;
    for (const v of studiedWords()) {
      if ((it.by === 'r' && (vform(v) !== 'kanji' || v.r === v.w)) || it.keys.includes('v:' + v.w) || here.has(it.by === 'r' ? v.r : short(v)) || !words.every(w => fits(w, v, it.by))) continue;
      const k = alike(target, v, it.by) * 2 + Math.max(0, ...words.map(w => alike(w, v, it.by))) + Math.random() * 3; if (k > n) { n = k; top = v; }
    }
    return top ? add({ t: it.by === 'r' ? top.r : short(top), k: 'v:' + top.w, of }) : add({ t: it.by === 'r' ? 'こうかん' : 'to exchange', of });
  }
  // A pair is solved: a new word and a new answer take the two places. They never belong together (two tiles that arrive
  // at once would be a free pair): the new word's answer has been on the board for a while, as one of the spare ones,
  // and the new answer is for a word still to come, or for none.
  function refill(it, word) {
    const l = it.left.indexOf(word), r = it.right.indexOf(word), at = i => it.right.includes(i), any = a => a[Math.floor(Math.random() * a.length)];
    const w = any(it.next.filter(at)) ?? it.next[0];
    if (w != null) { it.next.splice(it.next.indexOf(w), 1); it.left[l] = w; }
    if (w != null && !at(w)) it.right[it.right.findIndex(j => j >= it.keys.length)] = w;   // (a board saved before this rule: its answer takes the place of a made-up one)
    const later = it.next.filter(i => !at(i)), ready = it.next.some(at);
    it.right[r] = later.length && (!ready || Math.random() < 0.5) ? any(later) : decoy(it);   // one answer for a later word is always waiting
    it.fresh = [w ?? null, it.right[r]];
  }
  // New words come from the scenes ahead first (nearest first), so you learn a word before you read it. Only the order
  // of new cards changes: words still wait for their kanji, as everywhere.
  function storyWords() {
    const out = new Map();
    // Words learned by their picture before a scene come back as cards first, oldest first: one look fades in days.
    for (const [w] of Object.entries(data().met || {}).sort((a, b) => (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0))) if (BY_WORD[w] && !cardOf('v:' + w)) out.set(w, out.size);
    for (const s of [...scenes(), ...bothStories().filter(x => x !== current()).flatMap(x => x.scenes)]) {
      if (data().read[s.id]) continue;
      for (const t of [...s.lines, ...clueLines(s), ...s.choices.flatMap(c => c.lines), ...s.end].map(l => l[1])) for (const w of GL[t] || [])
        if (BY_WORD[w[3]] && !cardOf('v:' + w[3]) && !out.has(w[3])) out.set(w[3], out.size);
    }
    return out;
  }
  // Many of those words wait for a kanji: the kanji of the nearest ones come first too, each after the parts it is built from.
  function storyKanji(words) {
    const out = [], add = k => { if (!k || appData.cards[k.kanji] || out.includes(k)) return; for (const d of deckParts(k)) add(d); if (!out.includes(k)) out.push(k); };
    for (const w of words.keys()) for (const ch of BY_WORD[w].k || []) add(BY_KANJI[ch]);
    return out.map(k => k.kanji);
  }
  function lessons(n, serial) {
    const ahead = storyWords(), signs = storyKanji(ahead), rank = { vocab: x => ahead.get(x.w) ?? Infinity, kanji: x => { const i = signs.indexOf(x.kanji); return i < 0 ? Infinity : i; } };
    const limits = { kanji: 'newPerDay', vocab: 'vocabPerDay', grammar: 'grammarPerDay' }, out = [], seen = new Set();
    // A session teaches two words from the story or the N3 list, one grammar point, one basic word you sorted as not known, one kanji.
    const turn = ['vocab', 'grammar', 'basic', 'vocab', 'kanji'];
    for (let i = 0; out.length < n && i < n * 4; i++) {
      const slot = turn[(i + serial) % 5], type = slot === 'basic' ? 'vocab' : slot;
      if (Number(appData.settings[limits[type]]) === 0) continue;
      let pool = newQueueOf(type, rank[type] && ahead.size ? 9999 : 6).filter(x => !seen.has(keyOf(type, x)));
      // The story's N3 words count as useful, however far down the list they stand.
      if (type === 'vocab' && ahead.size) { const have = new Set(pool); pool.push(...[...ahead.keys()].map(w => BY_WORD[w]).filter(v => v.jl === 'n3' && !have.has(v) && !seen.has('v:' + v.w) && unlocked('vocab', v))); }
      if (rank[type] && ahead.size) pool = pool.map((x, i) => [x, rank[type](x), i]).sort((a, b) => (a[1] === b[1] ? 0 : a[1] - b[1]) || a[2] - b[2]).map(a => a[0]);
      const x = slot === 'basic' ? pool.find(v => basicTodo(v)) || pool[0] : pool[0];
      const it = x && withParts([{ type, x, mode: 'learn' }])[0], key = it && keyOf(it.type, it.x);
      if (!it || seen.has(key)) continue;
      seen.add(key); out.push(it);
    }
    return out;
  }
  // One question in the exam's own format a session. The kind is chosen first, then the item: dialogues and texts take
  // turns (that is where the points are), with a quick reply now and then. Texts grow a little at a time (readOrder in index.html).
  const KINDS = ['dlg', 'read', 'dlg', 'read', 'dlg', 'qr'];
  function practice(n = played(), quiet = isQuiet()) {
    const from = { dlg: hardFirst(EXAM.dlg), qr: EXAM.qr, read: readOrder(EXAM.read) };
    for (const kind of quiet ? ['read'] : [KINDS[n % KINDS.length], 'dlg', 'read', 'qr']) {
      const x = nextPractice(from[kind] || [], 1, new Set())[0];
      if (x) return examItem(x);
    }
    return null;
  }
  // The exam questions are the biggest file: a session started before they arrived gets its question when they do.
  function examReady() {
    if (!session?.leg || session.queue.some(it => it.type === 'exam') || easing()) return;
    const at = session.queue.findIndex((q, j) => j > session.i && ['boss', 'find', 'story'].includes(q.type)), it = at > 0 && practice();
    if (it) { session.queue.splice(at, 0, it); saveSession(); }
  }
  // A new card needs three checks on later days before it can wait its turn: they can't be left to luck. How late a check is
  // counts in units of its own interval (a day late after one day is as bad as a week late after a week); the
  // very first check counts triple.
  const young = r => (r.c.reps || 0) <= 3 && !r.c.triaged && r.c.due >= addDays(today(), -21);
  const late = r => { const from = r.c.lastReview || r.c.due; return daysBetween(from, today()) / Math.max(1, daysBetween(from, r.c.due)) * ((r.c.reps || 0) <= 1 ? 3 : 1); };
  function build(pool) {
    const waiting = pool.filter(young).length;
    const left = pool.slice(), cut = rows => rows.forEach(r => left.splice(left.indexOf(r), 1));
    // Four places are for new cards' checks, the latest first. (More places, or a harder brake on new cards, left fewer
    // words known on exam day in a simulation of 189 days.) At least two places are for kanji and grammar: words have the boss too.
    const lostOnes = left.filter(lost).slice(0, 3); cut(lostOnes);
    const fresher = left.filter(young).sort((a, b) => late(b) - late(a)), places = 4, signs = fresher.filter(r => r.type !== 'vocab');
    const checks = [...new Set([...signs.slice(0, Math.max(2, places - fresher.filter(r => r.type === 'vocab').length)), ...fresher])].slice(0, places); cut(checks); checks.unshift(...lostOnes);
    // The boss holds the words you miss most, then the ones closest to being forgotten.
    // Four of the first and four of the others, so a fight is hard but usually won, and nobody meets the same word in
    // more than two fights a week.
    const rested = left.filter(r => r.type === 'vocab' && (data().fights[r.key] || []).filter(d => d > addDays(today(), -7)).length < 2 && !(data().fights[r.key] || []).includes(today()));
    const worst = rested.filter(r => (r.c.lapses || 0) >= 3).sort((a, b) => (b.c.lapses || 0) - (a.c.lapses || 0) || a.p - b.p).slice(0, 4);
    const fading = rested.filter(r => (r.c.lapses || 0) < 3 && r.x.jl !== 'n5').sort((a, b) => a.p - b.p).slice(0, 8 - worst.length), hard = [...worst, ...fading];
    if (hard.length >= 4) cut(hard);
    // Match boards: words you are likely to get, but not the ones you could match in your sleep. (Sorted most familiar first.)
    // A word you have missed three times or more is never settled by tapping: it goes to recall or to the boss. Basic (N5, N4)
    // words are the ones for the boards, which are quick; recall time is for the rest.
    const steady = () => { let ok = left.filter(r => r.type === 'vocab' && (r.c.lapses || 0) < 3 && !needsRepair(r.c)); const basic = ok.filter(r => ['n5', 'n4'].includes(r.x.jl)); if (basic.length >= 15) ok = basic; const from = Math.floor(ok.length * 0.15), band = ok.slice(from, from + Math.max(30, Math.floor(ok.length * 0.3)));
      return [...shuffle(band), ...ok.slice(0, from).reverse(), ...ok]; };
    // The hard boards mix levels: what matters is that the words are easy to confuse. The ones on the edge of being forgotten stay out.
    const known = () => { const ok = left.filter(r => r.type === 'vocab' && (r.c.lapses || 0) < 3 && !needsRepair(r.c)), from = Math.floor(ok.length * 0.25), band = ok.slice(from, from + Math.max(120, Math.floor(ok.length * 0.6))); return shuffle(band); };
    const m = hardBoard(known(), 'm') || board(steady(), 'm'); if (m) cut(m.rows);
    const r = hardBoard(known(), 's') || board(steady(), 's'); if (r) cut(r.rows);
    // Sentences: grammar points that are due, put in order piece by piece.
    const gates = left.filter(x => x.type === 'grammar' && x.x.order).slice(0, 2); cut(gates);
    // Recall: some you know, some in between, some about to go. (The pool is sorted most familiar first.)
    const pick = at => { const deep = left.filter(r => !(r.type === 'vocab' && r.x.jl === 'n5')), from = deep.length >= 8 ? deep : left, x = from[Math.min(from.length - 1, Math.floor(from.length * at))]; if (x) cut([x]); return x; };
    const mixed = [0.05, 0.4, 0.9, 0.6, 0.2, 0.95, 0.1, 0.3, 0.7, 0.8, 0.5, 0.15].slice(0, 12 - checks.length).map(pick).filter(Boolean), rows = lostOnes.length ? [] : mixed.splice(0, 1);
    for (let i = 0; i < 12; i++) { if (checks[i]) rows.push(checks[i]); if (mixed[i]) rows.push(mixed[i]); }
    const recall = rows.map(x => { const it = RailPath.practiceCard(x.type, x.x); if (lostOnes.includes(x)) delete it.gap; return it; });   // a forgotten word is asked as it stands
    // Fewer new cards while many are still waiting for a check.
    const fresh = lessons(waiting > 25 ? 4 : 5, 0), verbs = typeof conjItems === 'function' ? conjItems(2) : [], test = practice();
    const gate = gates.map(x => Object.assign(grammarQuiz(x.x, 'order'), { gate: true }));
    const queue = [m && m.it, ...recall.slice(0, 4), ...fresh.slice(0, 3), ...gate.slice(0, 1), ...verbs.slice(0, 1), r && r.it, tellApart(),
      ...recall.slice(4), ...fresh.slice(3), ...gate.slice(1), ...verbs.slice(1), test].filter(Boolean);
    if (hard.length >= 4) queue.push({ type: 'boss', mode: 'play', boss: played() % 3 + 1, keys: shuffle(hard.map(x => x.key)), hp: hard.length, max: hard.length, hearts: 5, miss: [], again: [] });
    queue.push({ type: 'find', mode: 'play', n: 1 });
    return queue;
  }
  // After three days or more away: one easy board, four words you know well, the box and the scene. No boss, nothing hard.
  const easing = () => away() >= 3 && !legs();
  function gentle(pool) {
    const m = board(pool.filter(r => r.type === 'vocab' && !r.c.lapses), 'm') || board(pool, 'm'), used = new Set(m ? m.it.keys : []);
    const known = pool.filter(r => !used.has(r.key) && !needsRepair(r.c)).slice(0, 4).map(x => RailPath.practiceCard(x.type, x.x));
    return [m && m.it, ...known, { type: 'find', mode: 'play', n: 1 }].filter(Boolean);
  }
  function start() {
    if (session || parked?.path || progressGate()) return;
    const held = new Set((parked?.queue.slice(parked.i) || []).filter(it => [...TYPES, 'part'].includes(it.type) && it.x).map(it => keyOf(it.type, it.x)));
    const n = legs(), pool = RailPath.duePool().filter(r => !held.has(r.key)), queue = easing() ? gentle(pool) : build(pool);
    queue.push({ type: 'story', mode: 'play', at: 0, leg: true });
    session = { queue, i: 0, revealed: false, done: 0, kind: 'study', type: 'all', small: 4, lessonLimit: 5, path: true, leg: n + 1, missed: 0, held: parked };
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
  const mine = it => ['match', 'boss', 'find', 'story', 'mix', 'looks'].includes(it?.type);
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function draw(it, frame) {
    clearInterval(clock);
    if (it.type === 'match') return drawMatch(it, frame);
    if (it.type === 'boss') return drawBoss(it, frame);
    if (it.type === 'find') return drawFind(it, frame);
    if (it.type === 'mix') return drawMix(it, frame);
    if (it.type === 'looks') return drawLooks(it, frame);
    return drawStory(it, frame);
  }
  const secs = ms => (ms / 1000).toFixed(1);
  // ---------- two you mix up ----------
  // A pair you take for each other, asked side by side: in a sentence, alone in kanji and (named pairs) by sound in another form. One pair a
  // session, at growing gaps (quest.mix[pair] = [rounds, clean rounds in a row, last day]). Nothing is graded: picking one of two proves little.
  const MIX_GAP = [1, 3, 7, 21, 60];
  function sides(pair) {
    const [a, b] = String(pair).split('|'), x = BY_WORD[a] && BY_WORD[b] ? [BY_WORD[a], BY_WORD[b]] : BY_KANJI[a] && BY_KANJI[b] ? [BY_KANJI[a], BY_KANJI[b]] : null;
    return x && { x, word: !!x[0].w, same: !!x[0].w && x[0].r === x[1].r };
  }
  function mixPairs() {   // the pairs you named, then kanji you picked wrongly, then words missed often that have a near twin
    const out = new Map(), miss = v => (cardOf('v:' + v.w)?.lapses || 0) + (v.ki ? cardOf(v.ki)?.lapses || 0 : 0), add = (a, b, n) => { const k = pairKey(a, b); if (sides(k) && n > (out.get(k) || 0)) out.set(k, n); };
    for (const v of VOCAB) if (v.nc && cardOf('v:' + v.w)) for (const w of v.nc.other.split('・')) if (BY_WORD[w] && cardOf('v:' + w)) { const n = v.nc.ask === w ? 1000 : miss(v) + miss(BY_WORD[w]); if (n >= 4) add(v.w, w, n); }
    for (const k of [...Object.keys(appData.confusions), ...Object.keys(appData.cards).filter(k => k.startsWith('p:')).map(k => k.slice(2))]) { const [a, b] = k.split('|'); if (BY_KANJI[a] && BY_KANJI[b] && cardOf(a) && cardOf(b)) add(a, b, 500); }
    return [...out].filter(([k]) => { const r = data().mix?.[k]; return !r || daysBetween(r[2], today()) >= MIX_GAP[r[1]]; }).sort((a, b) => b[1] - a[1]).map(a => a[0]);
  }
  const mixItem = (pair = mixPairs()[0]) => pair && sides(pair) ? { type: 'mix', mode: 'play', pair, q: shuffle([...(pairKeys(pair) ? [[0, 'e'], [1, 'e']] : []), [0, 's'], [1, 's'], [0, 'k'], [1, 'k']]), i: 0, miss: 0, chosen: null, met: !!data().mix?.[pair] } : null;
  // The card of a named pair: what you hear differently (つくる, つかう), one picture with both, and what it stands for. It comes
  // before the questions, after every answer and from the cards of both words.
  function pairKeys(pair) { const s = sides(pair), k = s?.word && s.x[0].nc?.key; return k && s.x.every(v => k[v.w]) ? k : null; }
  const lit1 = (r, i) => [...r].map((c, j) => j === i ? `<mark>${esc(c)}</mark>` : esc(c)).join('');
  function pairCard(pair, me) {
    const s = sides(pair), k = pairKeys(pair), te = v => conjugate(v)?.te?.[1];
    return `<div class="pair-card"><img class="card-img" src="${esc(s.x[0].nc.img)}" data-kanji="${esc('m:' + pair)}" alt="One picture for both words" onerror="imgFallback(this)">
      ${s.x.map(v => `<div class="${v === me ? 'me' : ''}"><b lang="ja">${lit1(v.r, k[v.w][0])}</b><span><b>${esc(short(v))}</b> <span lang="ja">${esc(v.w)}</span><br>${esc(k[v.w][1]).replace(/[A-Z]{3,}/, '<em>$&</em>')}</span>${sayBtn(sayText(v.w, v.r), 'Play ' + v.w)}</div>`).join('')}
      <p>It stays in every form: <span lang="ja">${s.x.map(v => lit1(te(v) || v.r, k[v.w][0])).join(' · ')}</span></p></div>`;
  }
  function showPair(pair) { if (pairKeys(pair)) { showModal('', `<h2>Tell these two apart</h2>${pairCard(pair)}`); document.querySelector('#modal .eyebrow').textContent = 'Easy to mix up'; } }
  function mixNote({ x, word }) {
    if (word) return (x.filter(v => v.nc && v.nc.other.split('・').includes(x[v === x[0] ? 1 : 0].w)).sort((a, b) => a.nc.other.length - b.nc.other.length)[0]?.nc.note) || '';
    const g = groupsOf(x[0].kanji).find(g => g.kanji.includes(x[1].kanji));
    return g ? x.map(k => `${k.kanji} ${(g.tips || {})[k.kanji] || k.keyword}`).join('. ') + '.' : '';
  }
  function drawMix(it, frame) {
    const s = sides(it.pair), [at, how] = it.q[it.i], me = s.x[at], shown = it.chosen != null, name = x => s.word ? x.w : x.kanji, mean = x => s.word ? short(x) : x.keyword;
    const note = mixNote(s), line = note ? `<div class="g-contrast"><span lang="ja">${esc(note).replace(/([.。]) (?=[^ ]*[\u3040-\u30ff\u4e00-\u9fff])/g, '$1<br>')}</span></div>` : '';
    const both = pairKeys(it.pair);
    if (!it.met && both) return frame(`<div class="eyebrow">They sound alike</div><h2>Tell these two apart</h2>${pairCard(it.pair)}`, '<div class="row one"><button class="ans next" id="mix-go">Try it</button></div>');
    if (!it.met) return frame(`<div class="eyebrow">Easy to mix up</div><h2>Tell these two apart</h2><div class="match-list mix-two">${s.x.map(x => `<div><b lang="ja">${s.word ? rubyHtml(x.w, x.r) : esc(x.kanji)}</b><span>${esc(mean(x))}</span>${s.word ? sayBtn(sayText(x.w, x.r), 'Play ' + x.w) : ''}</div>`).join('')}</div>${line}`,
      '<div class="row one"><button class="ans next" id="mix-go">Try it</button></div>');
    // What is asked: the sentence with the word missing (or its meaning), then the word alone. Answers in hiragana, unless both sound the same.
    let ask, pick = s.word && !s.same ? x => x.r : name, done = '';
    if (s.word && how === 's') {
      const g = (it.g ||= {})[at] ||= RailPath.gapFor(me, (data().mix?.[it.pair]?.[0] || 0) + at) || ['', '', 0];
      ask = g[0] && GL[g[0]] ? `<div class="g-q gap" lang="ja">${shown ? glossHtml(g[0]) : RailPath.gapHtml(g, me)}</div><p>${esc(g[1])}</p>` : `<h2>${esc(mean(me))}</h2>`;
    } else if (how === 'e') {   // only the sound, in a form that hides the ending: つくって, つかいます
      const forms = conjugate(me) || {}, f = ['te', 'masu', 'ta', 'nai', 'tara'].filter(f => forms[f]), say = f.length ? forms[f[((data().mix?.[it.pair]?.[0] || 0) + it.i) % f.length]] : [me.w, me.r];
      ask = `<div class="rail-glyph" lang="ja" style="--letters:${[...say[1]].length}">${esc(say[1])}</div>${shown ? '' : '<p>Make or use?</p>'.replace('Make or use', esc(s.x.map(v => short(v).replace(/^to /, '')).join(' or ').replace(/^./, c => c.toUpperCase())))}`; pick = mean;
      if (!shown && it.heard !== it.i) { it.heard = it.i; autoSpeak(say[1]); }
    } else if (s.word) { ask = `<div class="rail-glyph" lang="ja" style="--letters:${Math.max(3, [...me.w].length)}">${esc(me.w)}</div>${shown ? '' : `<p>${s.same ? 'What does it mean?' : 'How do you read it?'}</p>`}`; if (s.same) pick = mean; }
    else { const v = how === 's' && (me.vocab || []).find(v => v.w.length > 1 && v.w.includes(me.kanji) && !v.w.includes(s.x[1 - at].kanji));
      ask = v ? `<div class="g-q gap" lang="ja">${esc(shown ? v.w : v.w.replaceAll(me.kanji, '〇'))}</div><p><span lang="ja">${esc(v.r)}</span> · ${esc(v.m)}</p>` : `<h2>${esc(mean(me))}</h2>`; }
    if (shown && both) done = pairCard(it.pair, me);
    else if (shown) done = `<p class="mix-right"><b lang="ja">${s.word ? rubyHtml(me.w, me.r) : esc(me.kanji)}</b> ${esc(mean(me))}</p>${RailPath.hookFor({ type: s.word ? 'vocab' : 'kanji', x: me, bare: true }).replace(/<button class="small-btn own-edit"[\s\S]*?<\/button>/, '')}${it.chosen !== at ? line : ''}`;
    frame(`<div class="eyebrow">Tell them apart · ${it.q.length - it.i - (shown ? 1 : 0)} to go</div>${ask}<div class="boss-opts">${s.x.map((x, i) => `<button class="tile${shown ? (i === at ? ' got' : i === it.chosen ? ' bad' : ' gone') : ''}" data-which="${i}" ${shown ? 'disabled' : ''} lang="${how === 'e' || (s.same && how === 'k') ? 'en' : 'ja'}"><span>${esc(pick(x))}</span></button>`).join('')}</div>${done}`,
      shown ? '<div class="row one"><button class="ans next" id="mix-next">Next</button></div>' : '');
    if (shown && !it.said) { it.said = true; if (s.word) autoSpeak(sayText(me.w, me.r)); }
  }
  function pickMix(i) {
    const it = session?.queue[session.i]; if (it?.type !== 'mix' || it.chosen != null || !fresh()) return;
    it.chosen = i; if (i !== it.q[it.i][0]) { it.miss++; if (it.q.length < 10) it.q.push(it.q[it.i]); }   // a wrong one is asked again at the end, up to ten questions in all
    drawnItem = null; renderSession();
  }
  function nextMix() {
    const it = session?.queue[session.i]; if (it?.type !== 'mix' || it.chosen == null) return;
    it.chosen = null; it.said = false; stopAudio(); drawnItem = null;
    if (++it.i < it.q.length) return renderSession();
    const all = data().mix ||= {}, r = all[it.pair] || [0, 0]; all[it.pair] = [r[0] + 1, it.miss ? 0 : Math.min(r[1] + 1, 4), today()]; saveData(); next();
  }
  // ---------- look-alikes ----------
  // "Which one?": ten quick questions over five families of kanji that look alike (lookalikes.json), two from each, against the clock.
  // You see the meaning and a word with the kanji missing, and pick it among its look-alikes. A right pick goes straight on; a
  // wrong one stops to show the two drawn side by side, costs two seconds, and that pair comes back in "Tell them apart".
  // Only kanji you have studied. Nothing is graded. quest.fam[family] keeps the gaps, like quest.mix.
  const LOOKS = 10, met1 = c => !!BY_KANJI[c] && (cardOf(c)?.reps || 0) >= 1;
  function looksItem() {
    const mixed = Object.keys(appData.confusions), fams = LOOK.map(g => ({ g, ks: g.kanji.filter(met1) })).filter(f => f.ks.length >= 2 && (r => !r || daysBetween(r[2], today()) >= MIX_GAP[r[1]])(data().fam?.[f.g.id]))
      .map(f => ({ ...f, n: f.ks.reduce((a, c) => a + (cardOf(c).lapses || 0), 0) / f.ks.length + mixed.filter(k => k.split('|').every(c => f.ks.includes(c))).length * 3 - (data().fam?.[f.g.id]?.[0] || 0) + Math.random() })).sort((a, b) => b.n - a.n);
    const seen = new Set(), qs = [];
    // Always four choices: a small family is filled up with kanji that share its parts.
    const known = Object.keys(appData.cards).filter(met1), near = (k, ks) => { const A = new Set(BY_KANJI[k].components || []); return known.filter(c => !ks.includes(c)).map(c => [c, (BY_KANJI[c].components || []).filter(x => A.has(x)).length * 2 + Math.random()]).sort((a, b) => b[1] - a[1]).map(a => a[0]); };
    for (const f of fams) {
      if (qs.length >= LOOKS) break;
      const two = shuffle(f.ks.filter(c => !seen.has(c))).sort((a, b) => (cardOf(b).lapses || 0) - (cardOf(a).lapses || 0)).slice(0, 2); if (two.length < 2) continue;
      two.forEach(c => seen.add(c));
      // One time in three the same kanji is asked twice, so the second answer is never simply the one that is left.
      for (const k of Math.random() < 1 / 3 ? [two[0], two[0]] : two) {
        const ws = (BY_KANJI[k].vocab || []).filter(v => v.w.length > 1 && v.w.includes(k) && !f.ks.some(c => c !== k && v.w.includes(c))), fresh = ws.filter(v => !qs.some(q => q.k === k && q.w?.[1] === v.r)), w = (fresh.length ? fresh : ws)[Math.floor(Math.random() * (fresh.length || ws.length))];
        qs.push({ g: f.g.id, k, o: shuffle([...two, ...shuffle(f.ks.filter(c => !two.includes(c))), ...near(k, f.ks)].slice(0, 4)), w: w ? [w.w.replaceAll(k, '〇'), w.r] : null });
      }
    }
    if (qs.length < 6) return null;
    // The two of a family never follow each other: the second would be the one that is left.
    const a = shuffle(qs.filter((_, i) => i % 2 === 0)), b = a.map(x => qs.find(y => y.g === x.g && y !== x));
    return { type: 'looks', mode: 'play', qs: [...a, ...b], i: 0, miss: [], chosen: null, ms: 0 };
  }
  // One place a session for telling things apart: a pair you named as soon as it is due, then the day's look-alikes, then other pairs.
  function tellApart() {
    const pair = mixPairs()[0], named = pair && sides(pair).word && sides(pair).x.some(v => v.nc?.ask && pairKey(v.w, v.nc.ask) === pair);
    return named ? mixItem(pair) : Object.values(data().fam || {}).some(r => r[2] === today()) ? mixItem(pair) || looksItem() : looksItem() || mixItem(pair);
  }
  function drawLooks(it, frame) {
    const over = it.i >= it.qs.length, best = data().best.looks;
    if (over) {
      drawnItem = null;
      return frame(`<div class="eyebrow">Look-alikes</div><h2>${secs(it.ms)} seconds${it.record ? ' · new best!' : ''}</h2><p>${it.qs.length - it.miss.length} of ${it.qs.length} told apart${best && !it.record ? ` · best ${secs(best)} s` : ''}</p>
        ${it.miss.length ? `<div class="match-list looks-missed">${it.miss.map(([k, c]) => `<div><button class="row-word" data-open-k="${esc(k)}"><b lang="ja">${esc(k)}</b><span>${esc(BY_KANJI[k].keyword)}</span><small>not <span lang="ja">${esc(c)}</span> ${esc(BY_KANJI[c].keyword)}</small><i aria-hidden="true">›</i></button></div>`).join('')}</div><p>${it.miss.length === 1 ? 'This pair comes' : 'These pairs come'} back side by side.</p>` : ''}`,
        '<div class="row one"><button class="ans next" id="game-next">Continue</button></div>');
    }
    const q = it.qs[it.i], k = BY_KANJI[q.k], shown = it.chosen != null, g = LOOK.find(x => x.id === q.g), last = it.i ? it.qs[it.i - 1] : null;
    if (shown) {   // wrong: what tells the two apart, and nothing else
      const row = (c, ok) => `<button class="look-row${ok ? ' me' : ''}" data-open-k="${esc(c)}">${g?.strokes?.[c] && g.strokes[q.o[it.chosen]] ? strokeSvg(g, c) : `<b lang="ja">${esc(c)}</b>`}<span><b>${esc(BY_KANJI[c].keyword)}</b>${ok ? '' : ' <small>you picked this</small>'}<br>${esc((g?.tips || {})[c] || '').replace(/^[^:]{1,24}: /, '')}</span></button>`;
      return frame(`<div class="eyebrow">Look-alikes · ${it.i + 1} of ${it.qs.length}</div><h2>${esc(k.keyword)} is <span lang="ja">${esc(q.k)}</span></h2><div class="look-two">${row(q.k, true)}${row(q.o[it.chosen])}</div>`, '<div class="row one"><button class="ans next" id="looks-next">Next</button></div>');
    }
    it.t0 = Date.now() - it.ms; it.at = Date.now();
    frame(`<div class="eyebrow">Look-alikes · ${it.i + 1} of ${it.qs.length}</div><div class="match-top"><span id="match-clock">${secs(it.ms)} s</span>${last && it.miss.at(-1)?.[0] !== last.k ? `<b class="combo"><span lang="ja">${esc(last.k)}</span> ✓</b>` : ''}<span>${best ? `Best ${secs(best)} s` : 'Which one?'}</span></div>
      <div class="look-ask"><h2>${esc(k.keyword)}</h2><p lang="ja">${q.w ? `${esc(q.w[0])}（${esc(q.w[1])}）` : ''}</p></div>
      <div class="look-tiles">${q.o.map((c, i) => `<button class="tile" data-look="${i}" lang="ja">${esc(c)}</button>`).join('')}</div>`, '');
    clock = setInterval(() => { const el = document.getElementById('match-clock'); if (!el || document.hidden) return el || clearInterval(clock); el.textContent = secs(Date.now() - it.t0) + ' s'; }, 100);
  }
  function pickLook(i) {
    const it = session?.queue[session.i], q = it?.qs?.[it.i]; if (it?.type !== 'looks' || !q || it.chosen != null || !fresh()) return;
    if (window.event?.isTrusted && Date.now() - it.at < 250) return;   // the second half of a double tap is not an answer
    it.ms = Date.now() - it.t0;
    if (q.o[i] === q.k) return nextLook();
    it.chosen = i; it.ms += 2000; it.miss.push([q.k, q.o[i]]); noteConfusion(q.k, q.o[i]);
    const r = data().mix?.[pairKey(q.k, q.o[i])]; if (r) data().mix[pairKey(q.k, q.o[i])] = [r[0] + 1, 0, today()];   // mixed up again: its gaps start over
    saveData(); drawnItem = null; renderSession();
  }
  function nextLook() {
    const it = session?.queue[session.i]; if (it?.type !== 'looks' || it.i >= it.qs.length) return;
    it.chosen = null; it.i++;
    if (it.i >= it.qs.length) {
      const fam = data().fam ||= {};
      for (const g of new Set(it.qs.map(q => q.g))) { const r = fam[g] || [0, 0], bad = it.qs.some(q => q.g === g && it.miss.some(m => m[0] === q.k)); fam[g] = [r[0] + 1, bad ? 0 : Math.min(r[1] + 1, 4), today()]; }
      const best = data().best.looks; if (it.qs.length === LOOKS && !it.miss.length && (!best || it.ms < best)) { data().best.looks = it.ms; it.record = !!best; }
      saveData();
    }
    renderSession();
  }
  // A word in a result list opens its card: picture, story and examples.
  const openRow = v => `<button class="row-word" data-v="${esc(v.w)}" aria-label="${esc(v.w)}: open its card"><b lang="ja">${furiHtml(v.w, v.r)}</b><span>${esc(short(v))}</span><i aria-hidden="true">›</i></button>`;
  function drawMatch(it, frame) {
    const done = it.ok.length === it.keys.length, board = it.hard ? it.by + '8' : it.by, best = data().best[board];
    it.t0 = Date.now() - it.ms;
    const tile = (side, i) => { const made = it.hard && side === 'r', v = made ? null : wordOf(it.keys[i] || it.extra), got = it.ok.includes(i), sel = it.sel && it.sel[0] === side && it.sel[1] === i;
      const text = side === 'l' ? '' : made ? answerText(it, i) : it.by === 'r' ? v.r : short(v);
      return `<button class="tile${got ? ' got' : ''}${got && it.pop === i ? ' pop' : ''}${text.length > 26 ? ' long' : ''}${sel ? ' sel' : ''}${it.hard && it.fresh?.[side === 'l' ? 0 : 1] === i ? ' fresh' : ''}" data-tile="${side}${i}" ${got ? 'disabled' : ''} ${side === 'l' || it.by === 'r' ? 'lang="ja"' : ''}><span>${side === 'l' ? it.by === 's' ? esc(v.r) : front(v) : esc(text)}</span></button>`; };
    const combo = it.combo > 1 && !done ? `<b class="combo">${it.combo} in a row</b>` : '';
    if (done) drawnItem = null;   // the result starts at the top
    frame(`<div class="eyebrow">Speed match${it.hard && !done ? ` · ${it.ok.length} of ${it.keys.length}` : ''}</div>
      <h2>${done ? `${secs(it.ms)} seconds${it.record ? ' · new best!' : ''}` : it.by === 'r' ? 'Match each word to its reading' : it.by === 's' ? 'Match each sound to its meaning' : 'Match each word to its meaning'}</h2>
      ${done ? '' : `<div class="match-top"><span id="match-clock">${secs(it.ms)} s</span>${combo}<span>${best ? `Best ${secs(best)} s` : 'Set your first time'}</span></div>`}
      ${done ? `<div class="match-list">${it.keys.map((k, i) => { const v = wordOf(k); return `<div${it.mix?.[i] ? ' class="mixed"' : ''}>${openRow(v)}${it.miss.includes(i) ? `<small>${it.mix?.[i] ? `not <span lang="ja">${esc(it.mix[i])}</span> · ` : ''}comes back in a moment</small>` : '<small>✓</small>'}</div>`; }).join('')}</div>`
        : `<div class="tiles${it.hard ? ' hard' : ''}"><div>${it.left.map(i => tile('l', i)).join('')}</div><div>${it.right.map(i => tile('r', i)).join('')}</div></div>`}`,
      done ? '<div class="row one"><button class="ans next" id="game-next">Continue</button></div>' : '');
    if (!done) clock = setInterval(() => { const el = document.getElementById('match-clock'); if (!el || document.hidden) return el || clearInterval(clock); el.textContent = secs(Date.now() - it.t0) + ' s'; }, 100);
  }
  function tapTile(code) {
    const it = session?.queue[session.i], side = code[0], i = +code.slice(1);
    if (it?.type !== 'match' || it.ok.includes(i) || (it.hard ? !(side === 'l' ? it.left : it.right).includes(i) : !(i < it.keys.length || (side === 'r' && it.extra && i === it.keys.length)))) return;
    if (!it.sel || it.sel[0] === side) { it.sel = it.sel && it.sel[1] === i ? null : [side, i]; it.ms = Date.now() - it.t0; it.pop = null; if (it.by === 's' && side === 'l' && it.sel) { const v = wordOf(it.keys[i]); autoSpeak(sayText(v.w, v.r)); } return renderSession(); }
    const word = side === 'l' ? i : it.sel[1], other = side === 'l' ? it.sel[1] : i;
    it.ms = Date.now() - it.t0; it.sel = null; it.pop = word === other ? word : null;
    if (!fresh()) return;
    if (word === other) {
      it.ok.push(word); it.combo = (it.combo || 0) + 1;
      if (!it.miss.includes(word)) credit(it.keys[word], true, it.by, it.ms - (it.last || 0));
      it.last = it.ms;
      if (it.hard && it.ok.length < it.keys.length) refill(it, word);
      if (it.ok.length === it.keys.length) {
        const board = it.hard ? it.by + '8' : it.by, best = data().best[board];   // the hard boards have records of their own
        if (it.keys.length === (it.hard ? HARD : 5) && !it.miss.length && (!best || it.ms < best)) { data().best[board] = it.ms; it.record = !!best; }
        // A pair you mixed up is asked again, from memory: that answer is the one that counts.
        it.miss.filter(j => canGrade(it.keys[j])).forEach(j => insertLater(RailPath.practiceCard('vocab', wordOf(it.keys[j])), 1));
      }
      saveData();
      return renderSession();
    }
    // Wrong pair: the word you were looking at is the one to practise.
    if (!it.miss.includes(word)) it.miss.push(word);
    if (it.hard) {   // guessing costs two seconds, and the word you took it for is named at the end
      it.ms += PENALTY; it.t0 -= PENALTY; it.fresh = null;
      const o = other < it.keys.length ? wordOf(it.keys[other]) : BY_WORD[(it.decoys[other - it.keys.length].k || '').slice(2)];
      (it.mix ||= {})[word] = it.by === 'm' && o ? `${o.w} ${short(o)}` : answerText(it, other);
    }
    it.combo = 0; it.last = it.ms;
    saveSession();
    renderSession();
    for (const c of ['l' + word, 'r' + other]) document.querySelector(`[data-tile="${c}"]`)?.classList.add('bad');
    if (it.hard) document.querySelector('.match-top')?.classList.add('fined');
  }

  const BOSSES = { 1: ['すみまる', 'Sumimaru, the ink ghost'], 2: ['かさじい', 'Kasajii, the old umbrella'], 3: ['よるぎつね', 'Yorugitsune, the night fox'] };
  // How each thief fights. All of them ask you to remember, not to choose: say it to yourself, look, and be honest.
  //   Sumimaru splashes ink over the word; it clears in a moment.
  //   Kasajii turns it round: he shows the meaning, you say the Japanese.
  //   Yorugitsune's lantern burns for ten seconds, then the answer shows.
  // Only a word you missed comes back with four answers to choose from: that is how you win it back, and it never counts.
  const sayWhat = v => vform(v) === 'kanji' ? 'Say the reading and the meaning.' : 'Say what it means.';
  const TAUNT = { 1: 'He splashes ink.', 2: 'He turns it round. Say the word in Japanese.', 3: 'Answer before her lantern burns out.' };
  let lantern = 0, lit = null;
  function ask(it) {   // the question on screen, made once so a redraw or a resume shows the same one
    const key = it.keys[0], v = wordOf(key);
    if (it.q?.key === key) return it.q;
    if (!it.again.includes(key)) return it.q = { key, by: it.boss === 2 ? 'say' : 'recall', t0: Date.now() };
    let by = vform(v) === 'kanji' && (it.max + it.keys.length) % 2 ? 'r' : 'm', wrong = null;
    if (by === 'r') { wrong = readingTraps(v.r, v.w); if (!wrong) by = 'm'; }
    if (by === 'm') {
      wrong = [];
      // Verbs against verbs, nouns against nouns, about as advanced: the shape of the answer shouldn't give it away.
      const verb = w => /^to /.test(short(w)), pool = shuffle(studiedWords()), near = w => (verb(w) === verb(v) ? 0 : 2) + (w.jl === v.jl ? 0 : 1);
      for (const o of pool.map((w, i) => [w, near(w), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(a => a[0])) { if (!clash(o, v) && !wrong.some(x => clash(x, o))) wrong.push(o); if (wrong.length === 3) break; }
      wrong = wrong.map(short);
    }
    const right = by === 'r' ? v.r : short(v);
    return it.q = { key, by, right, opts: shuffle([right, ...wrong]), t0: Date.now() };
  }
  const picks = q => !!q.opts, answered = it => it.chosen != null || it.said != null;
  function drawBoss(it, frame) {
    clearTimeout(lantern);
    const [jp, en] = BOSSES[it.boss] || BOSSES[1], over = !answered(it) && !it.shown && !it.keys.length;   // every word is asked, and every missed one can be won back, whatever the hearts say
    const scene = (cls, slim) => `<div class="boss ${cls}">${slim ? '' : `<img src="images/story/boss${it.boss}.jpg" alt="${esc(en)}">`}<div><b lang="ja">${esc(jp)}</b><small>${esc(en)}</small>
      <div class="boss-hp" role="progressbar" aria-label="Words left to win back" aria-valuemin="0" aria-valuemax="${it.max}" aria-valuenow="${it.hp}"><i style="width:${it.hp / it.max * 100}%"></i></div>
      <span class="hearts" aria-label="${it.hearts} hearts left">${'♥'.repeat(it.hearts)}<i>${'♥'.repeat(5 - it.hearts)}</i></span></div></div>`;
    if (over) {
      const won = it.hearts > 0;
      if (!it.closed) { it.closed = true; if (won) data().won++; saveData(); }
      return frame(`${scene(won ? 'down' : '')}<h2>${won ? 'You won your words back!' : `${esc(en.split(',')[0])} got away`}</h2>
        <p>${won ? `${it.miss.length ? `${it.max - it.miss.length} from memory, ${it.miss.length} on the second try. Those come back tomorrow.` : 'All of them from memory.'}` : `${it.max - it.miss.length} word${it.max - it.miss.length === 1 ? ' is' : 's are'} yours. The others will be easier next time.`}</p>
        ${it.miss.length ? `<div class="match-list">${it.miss.map(k => { const v = wordOf(k); return `<div>${openRow(v)}</div>`; }).join('')}</div>` : ''}`,
        '<div class="row one"><button class="ans next" id="game-next">Continue</button></div>');
    }
    const q = ask(it), v = wordOf(q.key), word = (html, cls = '') => `<div class="rail-glyph boss-word ${cls}" lang="ja" style="--letters:${Math.max(3, Math.min(9, [...v.w].length))}">${html}</div>`;
    const full = `${word(furiHtml(v.w, v.r))}<p><span lang="ja">${esc(v.r)}</span> · <b>${esc(short(v))}</b> ${sayBtn(sayText(v.w, v.r))}</p>`;
    if (picks(q)) {   // winning a word back
      const shown = it.chosen != null, ok = shown && q.opts[it.chosen] === q.right;
      return frame(`${scene(shown ? (ok ? 'hit' : 'laugh') : '', shown)}${shown ? full : `${word(q.by === 'r' ? esc(v.w) : front(v))}<p>Win it back: ${q.by === 'r' ? 'how do you read it?' : 'what does it mean?'}</p>`}
        ${shown ? RailPath.hookFor({ type: 'vocab', x: v }) : ''}<div class="boss-opts">${q.opts.map((o, i) => `<button class="tile${shown ? (o === q.right ? ' got' : i === it.chosen ? ' bad' : '') : ''}" data-boss="${i}" ${shown ? 'disabled' : ''} ${q.by === 'r' ? 'lang="ja"' : ''}><span>${esc(o)}</span></button>`).filter((_, i) => !shown || q.opts[i] === q.right || i === it.chosen).join('')}</div>`,
        shown ? `<div class="row one"><button class="ans ${ok ? 'good' : 'again'}" id="boss-next">${ok ? 'Won back · next' : 'Next'}</button></div>` : '');
    }
    const say = q.by === 'say', kana = [...v.r], pic = it.hint ? RailPath.pictureFor({ type: 'vocab', x: v }) : '';
    if (!it.shown) {
      frame(`${scene('')}${say ? `<h2 class="boss-ask">${esc(short(v))}</h2><p lang="ja" class="boss-kana">${esc(kana[0])}${'＿'.repeat(kana.length - 1)}</p>` : word(front(v), it.boss === 1 && !it.inked ? 'inked' : '')}
        <p>${TAUNT[it.boss] || TAUNT[1]}${say ? '' : ' ' + sayWhat(v)}</p>${it.boss === 3 ? '<div class="lantern"><i></i></div>' : ''}${pic}
        ${!it.hint && RailPath.pictureFor({ type: 'vocab', x: v }) && (cardOf(q.key)?.lapses || 0) >= 3 ? '<button class="small-btn" id="boss-pic">Show my picture <small>(see it again tomorrow)</small></button>' : ''}`,
        '<div class="row one"><button class="ans reveal" id="boss-show">Show the answer</button></div>');
      it.inked = true;
      if (lit?.q !== q) lit = { q, at: Date.now() };   // a paused fight starts its ten seconds again
      if (it.boss === 3) lantern = setTimeout(() => { if (session?.queue[session.i] === it && it.q === q && !it.shown) reveal(); }, Math.max(0, 10000 - (Date.now() - lit.at)));
      return;
    }
    const partial = !say && !it.hint && vform(v) === 'kanji';
    frame(`${scene('', true)}${full}<p class="muted">Did you say it before looking?</p>${RailPath.hookFor({ type: 'vocab', x: v })}`,
      `${partial ? '<div class="row two partial"><button class="small-btn" id="boss-reading">Only knew reading</button><button class="small-btn" id="boss-meaning">Only knew meaning</button></div>' : ''}<div class="row two"><button class="ans skip" id="boss-miss">Missed it</button><button class="ans skip" id="boss-hit">Got it</button></div>`);
  }
  function reveal() { const it = session?.queue[session.i]; if (it?.type !== 'boss' || it.shown || !it.q || picks(it.q)) return; it.shown = true; session.shownAnswer = Date.now(); it.took = Date.now() - it.q.t0; drawnItem = null; renderSession(); }
  function hintBoss() { const it = session?.queue[session.i]; if (it?.type !== 'boss' || it.shown || !it.q) return; it.hint = true; lit = null; renderSession(); }   // the lantern starts again with the picture
  // Your own verdict after looking. It counts like any recall. Turned round (Kasajii), only a word you could say counts:
  // not finding the Japanese is no lapse, so that word simply stays due.
  function judge(hit, partial) {
    const it = session?.queue[session.i];
    if (it?.type !== 'boss' || !it.shown || !it.q || picks(it.q)) return;
    if (!fresh()) return;
    const key = it.q.key, say = it.q.by === 'say', ok = hit && !it.hint;
    const fights = data().fights; if (!(fights[key] || []).includes(today())) fights[key] = [...(fights[key] || []), today()].slice(-3);
    if (hit && it.hint) { if (canGrade(key)) { tomorrow(key, { type: 'vocab', x: wordOf(key), task: 'meaning' }); session.done++; } }
    else if (!say || ok) credit(key, hit, 'recall', Math.min(90000, it.took || 0), partial ? { partial } : {});
    it.keys.shift();
    if (hit) it.hp--; else { it.hearts = Math.max(0, it.hearts - 1); it.again.push(key); it.keys.push(key); }
    if (!hit && !it.miss.includes(key)) it.miss.push(key);
    Object.assign(it, { q: null, shown: false, hint: false, inked: false }); drawnItem = null;
    saveData(); renderSession();
  }
  function strike(i) {   // one of four answers, for a word missed earlier in this fight: practice only
    const it = session?.queue[session.i];
    if (it?.type !== 'boss' || it.chosen != null || !it.q || !picks(it.q) || !(i >= 0 && i < it.q.opts.length)) return;
    it.chosen = i;
    if (it.q.opts[i] === it.q.right) it.hp--;
    saveData(); renderSession();
  }
  function strikeNext() {
    const it = session?.queue[session.i];
    if (it?.type !== 'boss' || it.chosen == null) return;
    const key = it.keys.shift();
    if (it.q.opts[it.chosen] !== it.q.right && (it.tries = it.tries || {}, it.tries[key] = (it.tries[key] || 0) + 1) < 2) it.keys.push(key);   // two tries, then it rests until tomorrow
    it.chosen = null; it.q = null; drawnItem = null;   // the next word starts at the top
    renderSession();
  }

  // ---------- story ----------
  const clueLines = s => (s.look?.of || []).flatMap(o => [...(o.lines || []), ...(o.note ? [['n', ...o.note]] : [])]);
  const shows = when => !when || Object.entries(when).every(([id, p]) => Array.isArray(p) ? meter(id) >= p[0] && meter(id) <= p[1] : (data().picks[id]?.[0] ?? 0) === p);
  // The data team's three meters, added up from the decisions so far (never stored: the decisions are).
  const meter = k => Math.max(0, Math.min(10, team.scenes.reduce((a, s) => a + (data().picks[s.id] ? s.choices[data().picks[s.id][0]]?.fx[k] || 0 : 0), team.meters[k][2])));
  const metersHtml = fx => `<div class="meters">${Object.entries(team.meters).map(([k, [ja, en]]) => { const v = meter(k), d = fx?.[k] || 0; return `<div${d ? ` class="${d > 0 ? 'up' : 'down'}"` : ''}><small><span lang="ja">${plainFuri(ja)}</span> ${esc(en)}</small><i role="img" aria-label="${v} of 10"><b style="width:${v * 10}%"></b></i>${fx ? `<em>${d > 0 ? '▲ +' + d : d < 0 ? '▼ ' + d : '·'}</em>` : ''}</div>`; }).join('')}</div>`;
  // The scene as this reader sees it: earlier choices decide some lines, this one's choice the rest.
  function script(s) {
    const pick = data().picks[s.id]?.[0], before = s.lines.filter(l => shows(l[3]));
    if (s.look) return pick == null ? [...before, 'case'] : [...before, { pick }, ...s.choices[pick].lines, 'fx', ...s.end.filter(l => shows(l[3]))];
    if (pick == null && s.check && !data().check[s.id]) return [...before, 'check'];   // first, one question on what you just read
    return pick == null ? [...before, 'ask'] : [...before, { pick }, ...s.choices[pick].lines, ...s.end];
  }
  const voiceOn = () => { try { return localStorage.getItem('kanji_srs_voice') === '1'; } catch { return false; } };
  // A line never ends in a lone 。or ▶, nor an opening 「 at the edge: they stay with their word.
  // Stories are in Japanese. Every phrase has an EN button that shows or hides the English of that phrase only; what you
  // opened stays open while you are in the scene, and the next scene starts in Japanese again.
  const subs = new Set();
  const enBox = ja => `en-box${subs.has(ja) ? ' on' : ''}`, enBtn = ja => `<button class="en-btn" data-sub="${esc(ja)}" aria-label="English" aria-pressed="${subs.has(ja)}"></button>`;
  const phrase = (ja, en, html = spoken(ja, true)) => `<div class="${enBox(ja)}"><p lang="ja">${html}</p><p class="line-en">${esc(en)}</p></div>`;
  function toggleSub(t) {
    const ja = t.dataset.sub, on = !subs.has(ja);
    subs[on ? 'add' : 'delete'](ja);
    t.closest('.en-box').classList.toggle('on', on); t.setAttribute('aria-pressed', on);
  }
  const spoken = (t, en) => `${glossHtml(t)} ${sayBtn(t)}${en ? enBtn(t) : ''}`.replace(/「(<button class="gl[\s\S]*?<\/button>)/g, '<span class="nb">「$1</span>').replace(/(<button class="gl(?:(?!<button class="gl)[\s\S])*)$/, m => m.replace(/<[^>]*>/g, '').length < 10 && !m.includes('</span>') ? `<span class="nb">${m}</span>` : m);
  function lineHtml(l, isNew, proof) {
    const who = (story?.who || {})[l[0]] || (team?.who || {})[l[0]], face = team ? team.faces.indexOf(l[0]) : -1;
    return `<div class="line ${who ? l[0] === 'me' ? 'me' : 'said' : 'told'}${isNew ? ' new' : ''}${proof ? ' proof' : ''}">${proof ? '<small>Right. It was here:</small>' : ''}${who ? `<small>${face >= 0 ? `<i class="face" style="background-position:${face / (team.faces.length - 1) * 100}% 0"></i>` : ''}<span lang="ja">${esc(who[0])}</span> · ${esc(who[1])}</small>` : ''}
      ${phrase(l[1], l[2])}</div>`;
  }
  const pickHtml = (s, p) => `<div class="line picked"><small>You chose</small>${phrase(s.choices[p].ja, s.choices[p].en, `${glossHtml(s.choices[p].ja)} ${enBtn(s.choices[p].ja)}`)}</div>`;
  const chapter = s => { if (s.day) return `Data never sleeps · ${s.day[1]}`; const n = story.scenes.filter(x => x.ch === s.ch).indexOf(s) + 1; return `Chapter ${s.ch} · scene ${n}`; };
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
    if (subs.scene !== s.id) { subs.clear(); subs.scene = s.id; }
    const meet = it.prep || it.at || data().picks[s.id] != null ? [] : it.meet ? it.meet.ws.map(w => BY_WORD[w]).filter(Boolean) : ahead(s);
    if (s.look && it.at >= script(s).indexOf('case') && data().picks[s.id] == null) return drawCase(it, s, frame);
    if (meet.length) return drawAhead(it, s, meet, frame);
    const lines = script(s), at = Math.min(it.at, lines.length - 1), cur = lines[at], checking = cur === 'check', from = s.look && data().picks[s.id] ? lines.findIndex(l => l.pick != null) : 0, asking = cur === 'ask' || checking, last = !asking && at === lines.length - 1;
    if (last && !data().read[s.id]) { data().read[s.id] = today(); saveData(); }
    frame(`<div class="story-scene${checking ? ' no-en' : ''}"><div class="eyebrow">${chapter(s)}</div><h2 lang="ja">${glossHtml(s.t)}</h2>
      <img class="story-art" src="images/story/${s.id}.jpg" alt="${esc(s.en)}" onerror="this.hidden=true">
      <div class="story-tools"><button class="small-btn" id="story-voice" aria-pressed="${voiceOn()}">${voiceOn() ? '🔊 Reads aloud' : '🔈 Read aloud'}</button></div>
      <div class="lines">${lines.slice(0, at + 1).map((l, j) => j < from || l === 'ask' || l === 'check' ? '' : l === 'fx' ? metersHtml(s.choices[data().picks[s.id][0]].fx) : l.pick != null ? pickHtml(s, l.pick) : lineHtml(l, j === at, it.proof && l[1] === s.check?.[2])).join('')}</div>
      ${checking ? `<div class="story-ask"><small>Did you catch it? The answer is in the Japanese.</small><b>${esc(s.check[0])}</b>${options(s).map(i => `<button class="tile${(it.tried || []).includes(i) ? ' bad' : ''}" data-check="${i}" ${(it.tried || []).includes(i) ? 'disabled' : ''}><span>${esc(s.check[1][i])}</span></button>`).join('')}${it.tried?.length ? '<small>Not that one. Read it once more; tap a word for its meaning.</small>' : ''}</div>`
        : asking ? `<div class="story-ask"><b>${esc(s.ask)}</b>${s.choices.map((c, i) => `<div class="story-pick ${enBox(c.ja)}"><button class="tile" data-path="${i}" lang="ja"><span>${plainFuri(c.ja)}</span></button>${enBtn(c.ja)}<span class="line-en">${esc(c.en)}</span></div>`).join('')}</div>` : ''}
      ${last ? `${verdict(s)}<p class="story-more" lang="ja">${s === team?.scenes.at(-1) ? '第一週・終わり' : 'つづく'}</p>${s === team?.scenes.at(-1) ? '<p>End of week one. Want to know whose name that really is? Ask Claude for week two.</p>' : ''}` : ''}</div>`,
      asking ? '' : `<div class="row one"><button class="ans next" id="${last ? 'game-next' : 'story-next'}">${last ? 'To be continued…' : 'Next'}</button></div>`);
    const el = document.querySelector('.line.new') || document.querySelector('.story-ask');
    if (at > 0 && el) (asking ? document.querySelector('.story-ask') : el).scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' });
    if (it.spoken !== at && Array.isArray(cur)) { it.spoken = at; if (voiceOn()) autoSpeak(cur[1]); }
  }
  // Words of the scene you have no card for yet: the three that matter most, each learned by its picture and story before you
  // read. Only words with a hook, read here as on their card (or the hook would teach another reading).
  function ahead(s) {
    const n = new Map(), pick = data().picks[s.id]?.[0];
    for (const l of [...s.lines, ...clueLines(s), ...s.end, ...(pick == null ? s.choices.flatMap(c => c.lines) : s.choices[pick].lines)]) if (shows(l[3])) for (const w of GL[l[1]] || []) {
      const v = BY_WORD[w[3]];
      if (v && (v.mn || v.ki) && w[4] === v.r && /[\u4e00-\u9fff]/.test(v.w) && !cardOf('v:' + v.w) && !data().met?.[v.w]) n.set(v.w, { v, k: (n.get(v.w)?.k || 0) + 1 });
    }
    return [...n.values()].sort((a, b) => b.k - a.k || (a.v.p || 9999) - (b.v.p || 9999)).slice(0, 3).map(x => x.v);
  }
  // One word a page: picture and story. Then each once from memory, without choices, and again until you have it. Nothing is
  // graded and no card is made; the words go to the front of the new cards (data().met, storyWords).
  function drawAhead(it, s, words, frame) {
    const m = it.meet ||= { ws: words.map(v => v.w), i: 0, q: words.map((_, i) => i) }, learning = m.i < words.length, v = words[learning ? m.i : m.q[0]];
    if (!v) { meetDone(it); return drawStory(it, frame); }
    if (!m.i && !m.warm) { m.warm = true; warmPacks(words.map(v => picKanji(v)?.kanji || (v.img && v.id)).filter(Boolean)); }
    const say = sayBtn(sayText(v.w, v.r), 'Play ' + v.w), skip = '<button class="small-btn" id="story-prep">Skip to the scene</button>';
    if (learning) frame(`<div class="meet"><div class="eyebrow">New word ${m.i + 1} of ${words.length} · for the next scene</div>${meetHtml(v, say)}<div class="meet-skip">${skip}</div></div>`, `<div class="row one"><button class="ans next" id="meet-next">${m.i + 1 < words.length ? 'Next word' : 'Now from memory'}</button></div>`);
    else if (!m.open) frame(`<div class="meet"><div class="eyebrow">From memory · ${m.q.length} to go</div><div class="meet-ask" lang="ja">${rubyHtml(v.w, v.r)}</div><p>What does it mean? Think of the picture.</p><div class="meet-skip">${skip}</div></div>`, '<div class="row one"><button class="ans next" id="meet-show">Show me</button></div>');
    else frame(`<div class="meet"><div class="eyebrow">From memory</div>${meetHtml(v, say)}</div>`, `<div class="row two"><button class="ans again" id="meet-miss">Not yet</button><button class="ans good" id="meet-hit">I had it</button></div>`);
    const now = `${m.i}.${m.q.length}.${!!m.open}`;
    if (m.said !== now) { m.said = now; if (learning || m.open) autoSpeak(sayText(v.w, v.r)); }
  }
  const meetHtml = (v, say) => { const k = picKanji(v), src = k ? k.image : v.img;
    return `<div class="lesson"><div class="word-head"><span class="w" lang="ja">${rubyHtml(v.w, v.r)}</span>${say}</div><div class="keyword">${esc(short(v))}</div>${src ? `<img class="card-img" src="${esc(src)}" data-kanji="${esc(k ? k.kanji : v.id)}" alt="Picture for the memory hook" onerror="imgFallback(this)">` : ''}<div class="story">${wordHook(v)}</div></div>`; };
  function meetDone(it) {
    for (const w of (it.meet?.ws || []).slice(0, it.meet?.i)) (data().met ||= {})[w] ||= today();
    it.prep = true; drawnItem = null; saveData();
  }
  // ---------- the data team: look for clues, then decide ----------
  // A scene with "look" gives you time for two sources (a chart, a table, a query, an email, a talk). In each one you tap the
  // line, row or bar that answers a question: reading is how you find the clue. Some answers need a clue you may not have.
  const looked = s => data().looks?.[s.id]?.[0] || [];
  const KIND = { chart: '📊', table: '▦', sql: '⌨', mail: '✉', talk: '💬' };
  function wordsOf(o) {   // the words of a chart, table or query, to tap for their meaning
    const ts = [...new Set([o.title, ...(o.cols || []), ...(o.rows || []).flat(), ...(o.bars || []).map(b => b[0]), ...(o.code || []).map(c => c[1])])].filter(t => t && !/^\d/.test(t) && GL[t]?.length && /[一-鿿ァ-ヶ]/.test(t));
    return ts.length ? `<div class="case-words" lang="ja">${ts.slice(0, 9).map(t => glossHtml(t)).join('<span aria-hidden="true"> · </span>')}</div>` : '';
  }
  function sourceHtml(o, it) {
    const hit = it.hit, cls = i => hit && i === o.key ? ' hit' : it.bad === i ? ' miss' : '', dis = hit ? 'disabled' : '', code = (o.sql || o.code || []);
    const sqlText = t => esc(t).replace(/\b(SELECT|FROM|WHERE|ORDER BY|DELETE|JOIN|USING|AND|AVG)\b/g, '<b>$1</b>');
    const body = o.kind === 'chart' ? (() => { const lo = o.axis || 0, hi = o.axis ? 100 : Math.max(...o.bars.map(b => b[1]));
      return `<div class="cbars${o.axis ? ' trick' : ''}">${o.axis ? `<div class="axis"><span>${hi}</span><button class="${cls('axis')}" data-hunt="axis" ${dis}>${lo}</button></div>` : ''}${o.bars.map(([l, v], i) => `<button class="cbar${cls(i)}" data-hunt="${i}" ${dis}><small>${v}</small><i style="height:${Math.max(2, (v - lo) / (hi - lo) * 130)}px"></i><span lang="ja">${plainFuri(l)}</span></button>`).join('')}</div>`; })()
      : o.kind === 'table' ? `<div class="case-table"><table><thead><tr>${o.cols.map((c, j) => `<th${o.col ? ` data-hunt="${j}" class="tap${cls(j)}"` : ''} lang="ja">${plainFuri(c)}</th>`).join('')}</tr></thead><tbody>${o.rows.map((r, i) => `<tr${o.col ? '' : ` data-hunt="${i}" class="tap${cls(i)}"`}>${r.map((c, j) => `<td${o.col ? ` data-hunt="${j}" class="tap${cls(j)}"` : ''} lang="ja">${plainFuri(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
      : o.kind === 'sql' ? `<div class="sql">${o.code.map(([c, ja], i) => `<button class="${cls(i)}" data-hunt="${i}" ${dis}><code>${sqlText(c)}</code>${ja ? `<span lang="ja">-- ${plainFuri(ja)}</span>` : ''}</button>`).join('')}</div>`
      : `<div class="${o.kind === 'mail' ? 'mail' : ''} hunt-lines${hit ? ' done' : ''}">${o.kind === 'mail' ? `<div class="mail-head"><small>From</small> <span lang="ja">${plainFuri(o.from)}</span><br><small>Subject</small> <b lang="ja">${plainFuri(o.subj)}</b></div>` : ''}${o.lines.map((l, i) => `<div class="hunt${cls(i)}"${hit ? '' : ` data-hunt="${i}"`}>${lineHtml(o.kind === 'mail' ? ['n', ...l.slice(1)] : l)}${hit ? '' : '<button aria-label="This line"></button>'}</div>`).join('')}</div>`;
    return `<div class="source">${o.sql ? `<div class="sql small">${code.map(([c]) => `<code>${sqlText(c)}</code>`).join('')}</div>` : ''}${o.title ? `<div class="source-title"><span lang="ja">${plainFuri(o.title)}</span>${o.unit ? ` <small lang="ja">${plainFuri(o.unit)}</small>` : ''}</div>` : ''}${body}</div>${wordsOf(o)}`;
  }
  const clue = o => o.note || o.lines[o.key].slice(1);   // what you learned there
  function drawCase(it, s, frame) {
    const seen = looked(s), o = s.look.of.find(x => x.id === it.src), head = `<div class="eyebrow">${chapter(s)}</div>`;
    if (o) return frame(`<div class="story-scene case${it.hit ? '' : ' no-en'}">${head}<h2 lang="ja">${plainFuri(o.ja)}</h2><p class="hunt-ask${it.hit ? ' found' : ''}">${it.hit ? 'Clue found' : esc(o.hunt)}</p>${sourceHtml(o, it)}
        ${it.hit && o.note ? `<div class="line proof">${phrase(...o.note)}</div>` : ''}
        ${it.bad != null && !it.hit ? `<p class="muted" role="status">${it.miss >= 2 ? '' : 'Not that one. Read it once more; tap a word for its meaning.'}</p>` : ''}</div>`,
      it.hit ? `<div class="row one"><button class="ans next" id="case-back">${seen.length < s.look.n ? 'Back to the team' : 'Time to decide'}</button></div>` : it.miss >= 2 ? '<div class="row one"><button class="ans skip" id="case-show">Show me</button></div>' : '');
    const known = seen.length ? `<div class="known"><small>What you know</small>${seen.map(id => s.look.of.find(x => x.id === id)).map(x => `${phrase(clue(x)[0], clue(x)[1], `${glossHtml(clue(x)[0])} ${enBtn(clue(x)[0])}`)}`).join('')}</div>` : '';
    if (seen.length < s.look.n) return frame(`<div class="story-scene case">${head}<h2>Where do you look?</h2>${metersHtml()}<p class="case-left">${esc(s.look.ask)}</p>
      <div class="sources">${s.look.of.filter(x => !seen.includes(x.id)).map(x => `<div class="story-pick ${enBox(x.ja)}"><button class="tile" data-source="${x.id}"><i aria-hidden="true">${KIND[x.kind]}</i><span lang="ja">${plainFuri(x.ja)}</span></button>${enBtn(x.ja)}<span class="line-en">${esc(x.en)}</span></div>`).join('')}</div>${known}</div>`, '');
    frame(`<div class="story-scene case">${head}<h2>Your decision</h2>${metersHtml()}${known}
      <div class="story-ask"><b>${esc(s.ask)}</b>${s.choices.map((c, i) => c.need && !seen.includes(c.need) ? '<div class="locked">🔒 Another answer needs a clue you don’t have</div>' : `<div class="story-pick ${enBox(c.ja)}"><button class="tile" data-path="${i}" lang="ja"><span>${plainFuri(c.ja)}</span></button>${enBtn(c.ja)}<span class="line-en">${esc(c.en)}</span></div>`).join('')}</div></div>`, '');
  }
  const caseAt = () => { const it = session?.queue[session.i], s = it?.type === 'story' && byId(it.id); return s?.look && data().picks[s.id] == null ? [it, s, s.look.of.find(x => x.id === it.src)] : []; };
  function openSource(id) {
    const [it, s] = caseAt();
    if (!s || looked(s).includes(id) || looked(s).length >= s.look.n || !s.look.of.some(x => x.id === id)) return;
    Object.assign(it, { src: id, hit: false, bad: null, miss: 0 }); drawnItem = null; renderSession();
  }
  function hunt(v) {
    const [it, s, o] = caseAt();
    if (!o || it.hit) return;
    const i = v === 'axis' ? v : +v;
    if (i !== o.key) { it.bad = i; it.miss = (it.miss || 0) + 1; const y = $('sheet').scrollTop; renderSession(); $('sheet').scrollTop = y; return; }
    it.hit = true; it.bad = null;
    (data().looks ||= {})[s.id] = [[...looked(s), o.id], Date.now()];
    saveData(); const y = $('sheet').scrollTop; renderSession(); $('sheet').scrollTop = y;
    document.querySelector('.line.proof, .hunt.hit')?.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' });
  }
  function answerCheck(i) {
    const it = session?.queue[session.i], s = it?.type === 'story' && byId(it.id);
    if (!s?.check || data().check[s.id] || (it.tried || []).includes(i)) return;
    if (i === 0) { data().check[s.id] = [it.tried?.length ? 0 : 1, Date.now()]; it.tried = null; it.proof = true; saveData(); } else (it.tried ||= []).push(i);
    renderSession();
  }
  // Furigana without tap meanings: for text inside a button.
  function plainFuri(t) {
    let html = '', pos = 0;
    for (const [start, len, r] of GL[t] || []) { if (start < pos) continue; html += esc(t.slice(pos, start)) + furiHtml(t.slice(start, start + len), r); pos = start + len; }
    return html + esc(t.slice(pos));
  }
  function choose(p) {
    const it = session?.queue[session.i], s = it?.type === 'story' && byId(it.id);
    const c = s?.choices[p];
    if (!c || data().picks[s.id] || (s.look && (looked(s).length < s.look.n || (c.need && !looked(s).includes(c.need))))) return;
    data().picks[s.id] = [p, Date.now()];
    it.at = s.look ? script(s).findIndex(l => l.pick != null) + 1 : it.at + 1; it.proof = false; if (s.look) drawnItem = null;   // your choice stays on screen, with the first line it leads to
    saveData();
    renderSession();
  }
  // The scenes read so far, with the choices made: More → Story so far.
  function open(id) {
    if (!session) subs.clear();
    const all = following() === 'team' ? bothStories() : bothStories().reverse(), read = all.flatMap(x => x.scenes).filter(s => data().read[s.id]), s = id && byId(id);
    $('modal-body').innerHTML = `<div class="stack story-log"><div class="row-wrap" style="justify-content:space-between"><h2>${s ? `<span lang="ja">${esc(s.t)}</span>` : 'Story so far'}</h2>
      <button class="small-btn" id="${s ? 'go-story' : 'modal-close'}">${s ? '‹ All scenes' : 'Close'}</button></div>
      ${s ? `<img class="story-art" src="images/story/${s.id}.jpg" alt="${esc(s.en)}"><div class="story-scene"><div class="lines">${script(s).map(l => l === 'ask' || l === 'check' || l === 'case' || l === 'fx' ? '' : l.pick != null ? (s.look ? `<div class="known"><small>What you knew</small>${looked(s).map(k => s.look.of.find(x => x.id === k)).filter(Boolean).map(x => `${phrase(clue(x)[0], clue(x)[1], `${glossHtml(clue(x)[0])} ${enBtn(clue(x)[0])}`)}`).join('')}</div>` : '') + pickHtml(s, l.pick) : lineHtml(l)).join('')}</div>${s.look && data().picks[s.id] ? `<details><summary>What if you had chosen differently?</summary>${s.choices.map((c, i) => i === data().picks[s.id][0] ? '' : `<div class="lines what-if">${pickHtml(s, i).replace('You chose', 'The other way')}${c.lines.map(l => lineHtml(l)).join('')}</div>`).join('')}</details>` : ''}</div>`
        : `${team && story ? `<div class="series" role="group" aria-label="Which story your sessions follow">${[['team', team.en], ['train', story.en]].map(([k, t]) => `<button class="small-btn" data-series="${k}" aria-pressed="${following() === k}"><small>${following() === k ? 'You follow' : 'Switch to'}</small>${esc(t)}</button>`).join('')}</div>` : ''}
        ${all.map(st => { const got = st.scenes.filter(x => data().read[x.id]); return got.length ? `<div class="section-label">${esc(st.en)} · ${got.length} of ${st.scenes.length}</div>${got.map(x => `<button class="btn story-row" data-story="${x.id}"><img src="images/story/${x.id}.jpg" alt="" loading="lazy"><span class="label"><b lang="ja">${plainFuri(x.t)}</b><small>${x.day ? esc(x.day[1]) : chapter(x)} · ${esc(x.en)}</small></span><span aria-hidden="true">→</span></button>`).join('')}` : ''; }).join('')}`}</div>`;
    $('modal').hidden = false; $('modal').scrollTop = 0;
  }

  // ---------- clicks ----------
  function click(t) {
    if (t.dataset.tile) return tapTile(t.dataset.tile), true;
    if (t.dataset.look) return pickLook(+t.dataset.look), true;
    if (t.dataset.which) return pickMix(+t.dataset.which), true;
    if (t.dataset.boss) return strike(+t.dataset.boss), true;
    if (t.dataset.hook) return editHook(t.dataset.hook), true;
    if (t.id === 'hook-save') return saveHook(t.dataset.key), true;
    if (t.id === 'proud-done') { if (session) { session.proudSeen = true; stopAudio(); drawnItem = null; renderSession(); } return true; }
    if (t.id === 'guess-done') { if (session) { session.guessed = true; drawnItem = null; renderSession(); } return true; }
    if (t.dataset.check) return answerCheck(+t.dataset.check), true;
    if (t.dataset.path) return choose(+t.dataset.path), true;
    if (t.dataset.story) return open(t.dataset.story), true;
    if (t.dataset.sub != null) return toggleSub(t), true;
    if (t.dataset.source) return openSource(t.dataset.source), true;
    if (t.dataset.series) { appData.settings.story = t.dataset.series; appData.settingsAt = Date.now(); saveData(); if (!session) render(); return open(), true; }
    if (t.dataset.letter) return openLetter(t.dataset.letter), true;
    if (t.dataset.guess) { const [id, i] = t.dataset.guess.split(':'), y = $('sheet').scrollTop; if (byId(id) && guessed(byId(id)) == null) { data().guess[id] = [+i, Date.now()]; saveData(); if (session) { renderSession(); $('sheet').scrollTop = y; } else render(); } return true; }
    const it = session?.queue[session.i];
    switch (t.id) {
      case 'leg-start': case 'leg-again': if (session) closeSheet(); return start(), true;
      case 'scene-start': return readScene(), true;
      case 'go-story': return open(), true;
      case 'go-finds': return openFinds(), true;
      case 'go-chat': return openChat(), true;
      case 'case-show': { const o = caseAt()[2]; if (o) hunt(String(o.key)); return true; }
      case 'case-back': if (it?.type === 'story') { it.src = null; it.hit = false; drawnItem = null; renderSession(); } return true;
      case 'find-open': return openBox(), true;
      case 'letter-open': return openLetter(), true;
      case 'letter-close': $('modal').hidden = true; if (session) renderSession(); return true;
      case 'game-next': if (mine(it)) next(); return true;
      case 'boss-show': return reveal(), true;
      case 'boss-pic': return hintBoss(), true;
      case 'boss-hit': return judge(true), true;
      case 'boss-miss': return judge(false), true;
      case 'boss-reading': case 'boss-meaning': return judge(false, t.id.slice(5)), true;
      case 'story-prep': if (it?.type === 'story') { stopAudio(); meetDone(it); renderSession(); } return true;
      case 'meet-next': case 'meet-show': case 'meet-hit': case 'meet-miss': {
        const m = it?.meet; if (!m) return true;
        if (t.id === 'meet-next') m.i++;
        else if (t.id === 'meet-show') m.open = true;
        else { const i = m.q.shift(); if (t.id === 'meet-miss') m.q.push(i); m.open = false; if (!m.q.length) meetDone(it); }
        stopAudio(); drawnItem = null; renderSession(); return true;
      }
      case 'mix-go': if (it?.type === 'mix') { it.met = true; drawnItem = null; renderSession(); } return true;
      case 'mix-next': return nextMix(), true;
      case 'looks-next': return nextLook(), true;
      case 'boss-next': return strikeNext(), true;
      case 'story-next': if (it?.type === 'story') { it.at++; stopAudio(); renderSession(); } return true;
      case 'story-voice': try { localStorage.setItem('kanji_srs_voice', voiceOn() ? '0' : '1'); } catch { /* private window */ }
        if (it?.type === 'story') { if (voiceOn()) it.spoken = null; else stopAudio(); const y = $('sheet').scrollTop; renderSession(); $('sheet').scrollTop = y; } return true;
    }
    return false;
  }

  // ---------- home and end of session ----------
  // Where this pace leads, said once in More: the most useful N3 words, at your sessions a day of the last week (or your
  // goal while there is less than four days to go by).
  function pace() {
    const last = [...Array(7)].map((_, i) => legs(addDays(today(), -1 - i))), days = last.filter(Boolean).length, real = days >= 4, perDay = real ? last.reduce((a, b) => a + b, 0) / 7 : goal();
    let core = unseenOf('vocab').filter(v => coreWord(v)).length, basic = VOCAB.filter(basicTodo).length, gram = unseenOf('grammar').length, kan = unseenOf('kanji').length, d = 0;
    if (!core) return 'You have started all of the most useful N3 words.';
    for (; core > 0 && d < 900; d++) for (let i = 0; i < 5; i++) { const n = perDay; if (i === 1 && gram > 0) gram -= n; else if (i === 2 && basic > 0) basic -= n; else if (i === 4 && kan > 0) kan -= n; else core -= n; }
    const by = new Date(addDays(today(), d) + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    return `At ${real ? `your pace of the last week (${perDay.toFixed(1)} sessions a day)` : `${perDay} session${perDay === 1 ? '' : 's'} a day`}, you will have started the most useful N3 words by ${by}.`;
  }
  const dots = (n = legs()) => `<div class="leg-dots" role="img" aria-label="${Math.min(n, goal())} of ${goal()} sessions done today">${Array.from({ length: Math.max(goal(), n) }, (_, i) => `<i class="${i < n ? 'done' : i === n ? 'next' : ''}">${i < n ? '✓' : i + 1}</i>`).join('')}</div>`;
  const teaser = () => { const s = lastRead(); if (!s) return ''; const l = script(s).at(-1); return Array.isArray(l) ? glossHtml(l[1]) : ''; };
  function away() {   // days since the last study day, today not counted
    const days = [...Object.keys(appData.history), ...Object.keys(data().days)].filter(d => d < today()).sort();
    return days.length ? daysBetween(days.at(-1), today()) : 0;
  }
  function finish(frame) {
    clearInterval(clock);
    if (session.scene) return frame(`<div class="eyebrow">Story</div><h2>Next scene: one session away</h2>${dots()}${guessHtml(upcoming())}`, '<div class="row one"><button class="ans next" id="s-finish">Back to today</button></div>', true);
    // First the hardest word you remembered, with its card; then the cliffhanger, on a screen of its own; then the day.
    const hardest = session.proudSeen ? '' : proudCard();
    if (hardest) return frame(hardest, '<div class="row one"><button class="ans next" id="proud-done">Continue</button></div>', true);
    const tease = upcoming();
    if (tease?.guess && !session.guessed) {
      const made = guessed(tease) != null;
      return frame(`<div class="eyebrow">Before you go</div><div class="next-up"><img src="images/story/${tease.id}.jpg" alt=""><div><small>${chapter(tease)}</small><b lang="ja">？？？</b></div></div>${guessHtml(tease)}`,
        `<div class="row one"><button class="ans ${made ? 'next' : 'skip'}" id="guess-done">${made ? 'Continue' : 'No guess'}</button></div>`, true);
    }
    const won = appData.settings.showJourney && typeof Rally === 'object' ? Rally.check() : [];
    if (won.length) saveData();
    const n = legs(), g = goal(), full = n >= g, next = upcoming(), t = session.tally;
    const boss = session.history?.find(x => x.type === 'boss');
    frame(`<div class="eyebrow">Session ${n} complete</div>
      ${won.length ? Rally.won(won) : `<h2>${full ? 'That’s today done' : n === 1 ? 'One session down' : 'Nicely played'}</h2>`}
      ${dots(n)}
      <div class="leg-sum"><div><b>${session.done}</b><small>answers</small></div>${t?.n ? `<div><b>${Math.round(t.ok / t.n * 100)}%</b><small>right in games</small></div>` : ''}${boss ? `<div><b>${boss.max - boss.miss.length}/${boss.max}</b><small>from memory</small></div>` : ''}</div>
      ${next ? `<div class="next-up"><img src="images/story/${next.id}.jpg" alt=""><div><small>${full ? 'Tomorrow' : 'Next'} · ${chapter(next)}</small><b lang="ja">？？？</b>${next.guess ? `<em>${esc(next.guess[0])}</em>` : ''}</div></div>` : scenes().length ? '<p>You’ve reached the end of this part of the story. Your sessions go on; new scenes are added in an update.</p>' : ''}
      <p role="status">${!storageOk ? 'Storage unavailable. Back up from More.' : full ? 'You can stop here. Anything more is a bonus.' : `You can stop here: today counts. ${g - n} more for the full day.`}</p>`,
      full ? '<div class="row two"><button class="ans skip" id="leg-again">One more</button><button class="ans next" id="s-finish">Done for today</button></div>'
        : `<div class="row two"><button class="ans skip" id="s-finish">Stop for now</button><button class="ans next" id="leg-again">Session ${n + 1}</button></div>`, true);
  }
  function home(rally, quiet, message) {
    const paused = parked?.path, n = legs(), g = goal(), full = n >= g, waiting = unread(), next = waiting || upcoming();
    const letter = letterReady(), found = allItems().filter(has).length;
    const picture = next || lastRead(), recap = teaser(), trip = !!appData.night.days[today()]?.trip;
    const title = paused ? 'Pick up where you left off' : waiting ? 'Your next scene is ready' : full ? 'Today is done ✓' : easing() ? 'Welcome back' : `Session ${n + 1} of ${g}`;
    const sub = paused ? (parked.leg ? `Session ${parked.leg} is waiting, saved where you stopped.` : 'Your trip is saved where you stopped.') : waiting ? 'You unlocked it in your last session.'
      : full ? 'You can stop here. Anything more is a bonus.' : easing() ? 'Your words are safe. They come back a few at a time.' : trip && !n ? 'Today already counts. A session unlocks the next scene.' : 'About 15 min · games, new words, then the story.';
    const cta = paused ? ['go-resume', 'Continue'] : waiting ? ['scene-start', 'Read the scene'] : ['leg-start', full ? 'One more session' : easing() ? 'Ease back in · 5 min' : n ? `Start session ${n + 1}` : 'Start'];
    return `<section class="rail-home" lang="en">
      <header><b><span lang="ja">旅</span> Kanji</b><button id="path-more">More <span aria-hidden="true">···</span></button></header>
      <div class="rail-body">
        ${picture ? `<div class="quest-art${next && !waiting ? ' veiled' : ''}"><img src="images/story/${picture.id}.jpg" alt=""><div><small>${next ? chapter(next) : 'Story so far'}</small><b lang="ja">${next && !waiting && next.guess ? '？？？' : plainFuri(picture.t)}</b>${next?.guess && !waiting ? `<em>${esc(next.guess[0])}</em>` : ''}</div></div>` : ''}
        ${recap && next ? `<p class="quest-recap"><small>Last time</small><span lang="ja">${recap}</span></p>` : ''}
        <div class="rail-start"><h1>${title}</h1><p>${sub}</p>${dots()}</div>
        <button id="${cta[0]}" class="rail-cta">${cta[1]} <span aria-hidden="true">→</span></button>
        ${paused ? '' : `<button class="rail-one" id="study-now">Short on time? Study now for 2 min</button>`}
        ${parked && !paused ? '<button class="rail-one" id="go-resume">Resume previous session</button>' : ''}
        ${letter ? `<button class="rail-one letter" data-letter="${letter.id}">✉ A secret letter has opened</button>` : ''}
        ${rally}${chatLeft().length && chatGot() ? `<button class="rally-line" id="go-chat"><span class="rail-caption"><span>Deleted chat</span><span>${chatGot()}/${team.chat.lines.length} recovered ›</span></span></button>` : found ? `<button class="rally-line" id="go-finds"><span class="rail-caption"><span>Lost and found</span><span>${found}/${allItems().length} ›</span></span></button>` : ''}${quiet}
      </div>
      <small id="sync-line" role="status">${message}</small>
    </section>`;
  }
  return { looksItem, tellApart, sides, showPair, pairKeys, mixPairs, mixItem, blank, merge, forgot, practice, examReady, load, start, draw, mine, missed, click, home, finish, open, dots, legs, goal, build, script, canGrade, short, storyWords, lessons, find, openBox, get items() { return allItems(); }, played, proud, tomorrow, still, ownHook, pace, gentle, easing, ahead, get finds() { return allItems().filter(has).length; }, get story() { return story; }, get team() { return team; }, loadTeam, loadNear, hardBoard, alike, fits, answerText, hunt, meter, current, chapter, upcoming, lastRead, get chat() { return team ? [chatGot(), team.chat.lines.length] : null; }, get read() { return bothStories().flatMap(x => x.scenes).filter(s => data().read[s.id]).length; } };
})();
