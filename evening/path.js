'use strict';

// A small everyday session, independent of the exam planner. The entire
// queue, including the final scene, uses the normal pause/resume machinery.
const RailPath = (() => {
  const limit = 4;
  const trip = () => Math.max(0, ...Object.values(appData.night.days).map(d => d.trip || 0));
  const atNight = () => NightState.inWindow() || new Date().getHours() >= 19 || new Date().getHours() < 6;
  // Today's goal, in reviews: what comes due on a usual day, plus a share of
  // any backlog (cleared over about six weeks). Between 3 and 12 trips, so
  // it is never out of reach. It stays the same all day: cards reviewed
  // today still count toward the backlog it was worked out from.
  function dayGoal() {
    const t = today(), week = addDays(t,7);
    let behind = 0, soon = 0;
    for (const c of Object.values(appData.cards)) {
      if (!c.due) continue;
      if (c.lastReview === t && c.reps) behind++;
      else if (c.due <= t) behind++;
      else if (c.due <= week) soon++;
    }
    const set = Number(appData.settings.dayGoal);   // chosen in More → Review settings; else worked out, up to 48
    const goal = set > 0 ? set : Math.min(48, Math.max(12, Math.ceil((behind/45 + soon/7)/4)*4));
    const done = appData.history[t] || 0, left = Math.max(0, goal-done);
    return {goal, done, left, trips: Math.ceil(left/4), reached: done >= goal};
  }
  function goalLine(g = dayGoal()) {
    return `<div class="rail-goal"><div class="rail-caption"><span><b>Today</b> ${Math.min(g.done,g.goal)} / ${g.goal} reviews${g.done > g.goal ? ` · +${g.done-g.goal} bonus` : ''}</span>
      <span>${g.reached ? 'Goal done ✓' : `${g.trips} more trip${g.trips===1?'':'s'} · about ${g.trips*2} min`}</span></div>
      <div class="rail-track" role="progressbar" aria-label="Today's reviews" aria-valuemin="0" aria-valuemax="${g.goal}" aria-valuenow="${Math.min(g.done,g.goal)}"><i style="width:${Math.min(100,g.done/g.goal*100)}%"></i></div></div>`;
  }
  function home() {
    if (typeof Quest === 'object') return Quest.home(appData.settings.showJourney && typeof Rally === 'object' ? `<div class="rail-line">${Rally.line()}</div>` : '',
      isQuiet() ? `<button class="rail-one" id="quiet-off">🔇 Audio off until ${esc(quietClock())} · Turn on</button>` : '', syncMessage());
    const goal = dayGoal();
    const { earned, next, n } = journey(), dest = next || STATIONS.at(-1);
    const done = !!appData.night.days[today()]?.trip;
    const paused = parked?.path;
    const sub = paused ? 'Pick up where you left off.' : goal.reached ? 'You can stop here. Anything more is a bonus.' :
      done ? `Keep going: ${goal.trips} more short trip${goal.trips===1?'':'s'} to today’s goal.` : 'Five questions a trip. Take your time.';
    const stops = Math.min(earned.length, STATIONS.length-1);
    const previous = STATIONS[stops-1]?.[0] || 0;
    const fraction = next ? (n-previous)/(dest[0]-previous) : 1;
    const rally = typeof Rally === 'object' && Rally.stamps.length;
    const progress = !appData.settings.showJourney ? '' : rally ? `<div class="rail-line">${Rally.line()}</div>` : `<div class="rail-line">
        <div class="rail-caption"><span>${next ? 'Next stop' : 'Arrived'} · <b lang="ja">${dest[1]}</b> ${dest[2]}</span>
        <span>${n ? n+(next ? ' / '+dest[0] : '') : 'One recall away'}</span></div>
        <div class="rail-track" role="progressbar" aria-label="Cards recalled on a later day" aria-valuemin="0" aria-valuemax="${Math.max(n,dest[0])}" aria-valuenow="${n}">
          <i style="width:${fraction*100}%"></i>
        </div></div>`;
    return `<section class="rail-home" lang="en">
      <header><b><span lang="ja">旅</span> Kanji</b><button id="path-more">More <span aria-hidden="true">···</span></button></header>
      <div class="rail-body">
        <div class="rail-art">${railArt(stops,atNight())}</div>
        ${progress}
        <div class="rail-start">
          <h1>${paused ? 'Welcome back' : goal.reached ? 'Today’s goal done ✓' : done ? 'Nicely done' : 'A little Japanese'}</h1>
          <p>${sub}</p>
          ${goalLine(goal)}
        </div>
        <button id="${paused?'go-resume':'study-now'}" class="rail-cta">${paused ? 'Study now' : goal.reached ? 'One more trip' : done ? 'Next trip' : 'Study now'} <span aria-hidden="true">→</span></button>
        ${parked && !paused ? '<button class="rail-one" id="go-resume">Resume previous session</button>' :
          '<button class="rail-one" data-evening="night"><span aria-hidden="true">☾</span> Just one question</button>'}
        ${paused ? '' : typeof grammarToSort === 'function' && grammarToSort().length ? `<button class="rail-one" id="go-gtriage">Sort ${grammarToSort().length} N4 grammar points you may know</button>`
          : typeof wordsToSort === 'function' && wordsToSort().length ? `<button class="rail-one" id="go-wtriage">Sort ${wordsToSort().length} words you may know</button>` : ''}
        ${isQuiet() ? `<button class="rail-one" id="quiet-off">🔇 Audio off until ${esc(quietClock())} · Turn on</button>` : ''}
      </div>
      <small id="sync-line" role="status">${syncMessage()}</small>
    </section>`;
  }
  function syncMessage() {
    return SYNC.waiting || SYNC.failed || SYNC.journalBlocked || ['full','error','pullfail'].includes(SYNC.state) ||
      !storageOk ? esc(syncText()) : '';
  }
  function practiceCard(type,x) {
    // These prompts use direct recall and no autoplay, even if the full
    // planner has optional listening enabled.
    const c = appData.cards[keyOf(type,x)];
    // Grammar is tested the way the exam does: a sentence with a gap. You think first, then see the choices.
    if (type === 'grammar' && x.fill?.length) return {...grammarQuiz(x,'fill'), f:x.fill[((c?.reps || 0) + daysBetween('2026-01-01',c?.lastReview || today())) % x.fill.length], think:true};
    const task = type === 'vocab' ? (vform(x) === 'kanji' ? 'read' : 'meaning') :
      type === 'grammar' ? 'pattern' : type, it = {type,x,task,mode:'quiz'};
    // A word that has settled is asked inside a sentence every other time: you say the word that is missing.
    // (Not the day after it came back only on sight: then the plain word is asked.)
    if (type === 'vocab' && c && (c.stability || 0) >= 7 && c.reps >= 3 && c.reps % 2 && daysBetween(c.lastReview,c.due) >= 3 && !needsRepair(c)) { const gap = gapFor(x,c.reps); if (gap) it.gap = gap; }
    return it;
  }
  // The part of a word in a sentence that the gap hides: the word itself, or the stem of an inflected one, so the ending
  // stays in view (（　）きます for 続く). Zero when the two share too little to ask for (来る in 来ます is read differently).
  function hides(ja,g,v) {
    const said = ja.slice(g[0],g[0]+g[1]);
    if (said.startsWith(v.w)) return v.w.length;
    if (v.w === '来る' || said.startsWith('済みません')) return 0;
    let n = 0; while (n < said.length && said[n] === v.w[n]) n++;
    return /[㐀-鿿]/.test(said.slice(0,n)) ? n : 0;
  }
  // One of the word's own sentences, short and with few words you haven't met: [sentence, English, index of the word in it].
  function gapFor(v,n) {
    if (typeof EXAMPLES !== 'object' || !EXAMPLES) return null;
    const rows = (EXAMPLES[v.w] || []).map(([ja,en,gl])=>{
      const at = (gl || []).findIndex(g=>g[3] === v.w && g[4] === v.r && hides(ja,g,v));
      const unknown = (gl || []).filter(g=>BY_WORD[g[3]] && g[3] !== v.w && !appData.cards['v:'+g[3]] && BY_WORD[g[3]].jl !== 'n5').length;
      return at >= 0 && en && [...ja].length <= 32 && unknown <= 2 && gl.filter(g=>g[3] === v.w).length === 1 ? [ja,en,at] : null;
    }).filter(Boolean);
    return rows.length ? rows[n % rows.length] : null;
  }
  const GAP = '（　　）';
  function gapHtml([ja,,at],v) {
    const g = GL[ja]?.[at] || [0,0], start = g[0], len = hides(ja,g,v) || g[1], text = ja.slice(0,start)+GAP+ja.slice(start+len);
    if (!GL[text]) GL[text] = GL[ja].filter((_,i)=>i !== at).map(g=>g[0] > start ? [g[0]+GAP.length-len,...g.slice(1)] : g);
    return glossHtml(text).replace(GAP,`<span class="blank">${GAP}</span>`);
  }
  const bent = ([ja,,at],v) => { const g = GL[ja]?.[at]; return !!g && !ja.slice(g[0],g[0]+g[1]).startsWith(v.w); };
  function duePool() {
    const t = today(), pool = [];
    for (const type of [...TYPES,'part']) for (const x of deckOf(type)) {
      const key = keyOf(type,x), c = appData.cards[key];
      if (c && c.due <= t && (!c.reps || c.lastReview !== t)) {
        pool.push({key,type,x,c,p:c.reps ? recall(c) : 0});
      }
    }
    return pool.sort((a,b)=> b.p-a.p || a.c.due.localeCompare(b.c.due));
  }
  // The trip's last question is reading in context, built on words you have
  // studied: guessing at words you never met teaches little that lasts
  // (the gain from a guess stays with that one item), and nothing brings
  // them back. First a scene around one of your words, else a sentence from
  // one of your word cards. Mysteries and pictures stay under More, by choice.
  const studied = key => (appData.cards[key]?.reps || 0) >= 1;
  function ownSentence(pool) {
    if (typeof EXAMPLES !== 'object') return null;
    const has = w => (EXAMPLES[w] || []).length;
    const mine = VOCAB.filter(v => studied('v:'+v.w) && has(v.w));
    if (mine.length < 3) return null;
    const due = pool.map(r=>r.key.startsWith('v:') && BY_WORD[r.key.slice(2)]).filter(v => v && has(v.w));
    const [v,...rest] = shuffle(due.length ? due.slice(0,12) : mine);
    const others = shuffle(mine.filter(o => o !== v)).slice(0,2);
    const pick = o => { const xs = EXAMPLES[o.w]; return xs[Math.floor(Math.random()*xs.length)]; };
    const [ja,en] = pick(v);
    return {id:'@own', kind:'own', tap:true, ja, ask:'What does this say?', choices:[en, ...others.map(o=>pick(o)[1])],
      note:`${v.w}（${v.r}）${v.m}`, word:v.w};
  }
  function ending(pool) {
    const scenes = Evening.scenes(), seen = appData.night.days[today()]?.ids || {};
    const due = new Set(pool.map(r=>r.key));
    const scene = scenes.find(s=>!seen[s.id] && due.has('v:'+s.word)) || scenes.find(s=>!seen[s.id] && studied('v:'+s.word));
    if (scene) return {kind:'scene', id:scene.id};
    const q = ownSentence(pool);
    if (q) return {kind:'example', q};
    return {kind:'scene', id:(scenes.find(s=>studied('v:'+s.word)) || scenes[0]).id};
  }
  function getQuestion(it) {
    if (it.kind === 'example') return it.q;
    if (it.kind === 'case') {
      const story = NIGHT_STORIES.find(s=>s.id === it.id);
      const clue = story?.clues[it.index];
      return clue && {...clue,id:'@case',story};
    }
    if (it.kind === 'picture') {
      const p = NIGHT_PICTURES.find(p=>p.word === it.id);
      return p && Evening.imageQuiz(p);
    }
    return NIGHT_SCENES.find(s=>s.id === it.id);
  }
  function choose(pool,goal,slots = limit) {
    const picked = [];
    const take = row => {
      if (!row || picked.includes(row) || picked.length >= slots) return;
      picked.push(row);
    };
    // Open with something familiar, for momentum. The rest are the cards
    // closest to being forgotten: with a backlog, the easy ones can wait
    // and these can't. (The pool is sorted most familiar first.)
    const easy = () => pool.find(r=>!picked.includes(r) && !needsRepair(r.c)) || pool.find(r=>!picked.includes(r));
    take(easy());
    const linked = pool.find(r=>r.key === 'v:'+goal?.word);
    if (linked) take(linked);
    for (let i = pool.length-1; i >= 0 && picked.length < slots; i--) take(pool[i]);
    return picked.map(r=>practiceCard(r.type,r.x));
  }
  // One new card in a trip, so a backlog of reviews never stops new
  // learning: from the day's second trip, every other trip (the trips
  // between get a verb-form question). Grammar, words and kanji take turns,
  // each in its usual order (N4 grammar you sorted as "Not yet" first).
  function lesson(serial) {
    const limits = {kanji:'newPerDay',vocab:'vocabPerDay',grammar:'grammarPerDay'};
    const order = [['grammar','vocab','kanji'],['vocab','kanji','grammar'],['kanji','vocab','grammar']][(serial>>1) % 3];
    for (const type of order) {
      if (Number(appData.settings[limits[type]]) === 0) continue;
      const x = newQueueOf(type,1)[0];
      if (x) return withParts([{type,x,mode:'learn'}])[0];
    }
    return null;
  }
  function start() {
    if (session || parked?.path || progressGate()) return;
    // Reserve the current planner queue. The learner can return to the
    // same point after a short trip, with no card scheduled in both.
    const held = new Set((parked?.queue.slice(parked.i) || [])
      .filter(it=>[...TYPES,'part'].includes(it.type) && it.x)
      .map(it=>keyOf(it.type,it.x)));
    const pool = duePool().filter(r=>!held.has(r.key));
    const final = {type:'outing',mode:'play',...ending(pool)};
    const q = getQuestion(final);
    final.order = shuffle(q.choices.map((_,i)=>i));
    // The day's first trip is four reviews. Later trips swap the last review for one new card or a verb-form question, in turn.
    const serial = trip(), later = !!appData.night.days[today()]?.trip;
    const extra = !later || !pool.length ? null : serial % 2 ? lesson(serial) : (typeof conjItems === 'function' && conjItems(1)[0]) || null;
    const queue = choose(pool,q,extra ? limit-1 : limit);
    if (extra) queue.push(extra);
    if (!queue.length && !parked && !appData.night.days[today()]?.intro &&
        !Object.entries(appData.newByDay).some(([key,n])=>key.startsWith(today()) && n>0)) {
      // A fresh learner can still start. Introduce at most one lesson in
      // a day here, respecting prerequisite order and disabled decks.
      const limits = {kanji:'newPerDay',vocab:'vocabPerDay',grammar:'grammarPerDay'};
      for (const type of TYPES) {
        if (Number(appData.settings[limits[type]]) === 0) continue;
        const x = newQueueOf(type,1)[0];
        if (x) { queue.push(withParts([{type,x,mode:'learn'}])[0]); break; }
      }
    }
    queue.push(final);
    session = {queue,i:0,revealed:false,done:0,kind:'study',type:'all',small:limit,lessonLimit:1,path:true,missed:0,held:parked};
    openSheet();
  }
  // A second tab or device may have completed a paused card. Check again
  // just before accepting an answer, even if the storage event was late.
  function refresh() {
    try { if (!readOtherTab()) return false; } catch { storageOk = false; }
    const {queue,i} = session, t = today();
    session.queue = queue.filter((item,j)=>{
      if (j<i || !item.x || item.still || ['outing','conj','exam'].includes(item.type)) return true;
      const c = appData.cards[keyOf(item.type,item.x)];
      return item.mode==='learn' ? !c : c && c.due <= t && (!c.reps || c.lastReview !== t);
    });
    if (session.queue[i] === queue[i]) return true;
    session.revealed = false;
    session.shownAt = Date.now();
    return false;
  }
  function afterGrade(g) {
    if (session.leg) { const it = session.queue[session.i]; if (g === 1) Quest.missed(it); return; }   // a session runs to its end
    if (g === 1 && ++session.missed >= 2) {
      session.queue = session.queue.filter((row,j)=>j<=session.i || row.type === 'outing');
    }
  }
  function frame(content, bar, end = false) {
    const {i,queue} = session;
    const step = queue[i], pending = step?.mode === 'learn' ? 1 : 0;
    const total = queue.length+pending;
    const y = scrollFor(end ? null : step);
    $('sheet').innerHTML = `<div class="sheet-inner rail-round${!end && (step?.type === 'boss' || step?.x && step.type !== 'exam') ? ' steady' : ''}" lang="en">
      ${end ? '' : `<div class="sheet-top">
        <span class="sheet-btns"><button class="small-btn" id="s-close">Pause</button>${session.last?.i === i-1 ? '<button class="small-btn" id="path-undo" aria-label="Undo the last answer">↶ Undo</button>' : ''}</span>
        <div class="rail-dots" aria-hidden="true">${Array.from({length:total},(_,j)=>`<i class="${j<i?'past':j===i?'here':''}"></i>`).join('')}</div>
        <small>${i+1} of ${total}</small></div>`}
      <section class="rail-card">${content}</section></div>`;
    $('answer-bar').innerHTML = bar;
    $('sheet').scrollTop = y;
  }
  // The memory picture and its whole story, shown with every answer, known cards too: seeing all of it brings back the
  // other parts of the card (the learner asked for this; a known card once showed just its answer).
  function hookFor(it) {
    const {x,type} = it, c = appData.cards[keyOf(type,x)], own = typeof Quest === 'object' ? Quest.ownHook(keyOf(type,x), c) : '';
    const pk = type === 'vocab' && x.ki && BY_KANJI[x.ki];
    const src = type === 'vocab' ? (pk ? pk.image : x.img) : type === 'grammar' ? x.img : x.image;
    const id = type === 'vocab' ? (pk ? pk.kanji : x.id) : type === 'grammar' ? 'g:'+x.id : type === 'part' ? 'c:'+x.kanji : x.kanji;
    const text = type === 'vocab' ? wordHook(x) : type === 'grammar' ? (x.mn ? hookHtml(x.mn.hook,x.pattern).html : '') : storyHtml(x.story || '');
    const near = it.bare ? '' : mixLine(it);
    if (!src && !text) return own + near;
    const written = own.includes('own-hook');   // your own hook comes before the picture, the button to write one after it
    return `<div class="rail-hook">${written ? own : ''}${src ? `<img class="card-img small" src="${esc(src)}" data-kanji="${esc(id)}" alt="Picture for the memory hook" loading="lazy" onerror="imgFallback(this)">` : ''}
      ${text ? `<div class="story">${text}</div>` : ''}${near}${written ? '' : own}</div>`;
  }
  // The word it is easily taken for, when you have met that one too: 作る or 使う.
  function mixLine({x,type}) {
    const v = type === 'vocab' ? x : type === 'kanji' ? VOCAB.find(v=>v.ki === x.kanji && v.nc) : null;
    return v?.nc && v.nc.other.split('・').some(w=>appData.cards['v:'+w]) ? `<div class="g-contrast"><span class="tag">NOT</span> <span lang="ja">${kanjiLinks(v.nc.other)}</span> · <span>${esc(v.nc.note)}</span>${v.nc.key && Quest.pairKeys(pairKey(v.w,v.nc.ask)) ? ` <button class="small-btn" data-pair="${esc(pairKey(v.w,v.nc.ask))}">See both side by side</button>` : ''}</div>` : '';
  }
  // A kanji's readings as you would say them: サク・サ・つく（る）, each stem once (not つく.る · つく.り · -づく.り).
  function readings(k) {
    const seen = new Set(), kun = (k.kun || []).map(r=>r.replace(/-/g,'').split('.')).filter(([s])=>{ const key = soften(s); return !seen.has(key) && seen.add(key); });
    return [...(k.on || []),...kun.map(([s,e])=>e ? `${s}（${e}）` : s)].join(' · ');
  }
  // Only the picture, with no words: a hint before the answer.
  function pictureFor(it) {
    const {x,type} = it, pk = type === 'vocab' && x.ki && BY_KANJI[x.ki], src = type === 'vocab' ? (pk ? pk.image : x.img) : type === 'kanji' ? x.image : '';
    return src ? `<div class="rail-hook"><img class="card-img small" src="${esc(src)}" data-kanji="${esc(type === 'vocab' ? (pk ? pk.kanji : x.id) : x.kanji)}" alt="Your memory picture" onerror="imgFallback(this)"></div>` : '';
  }
  function draw(it) {
    if (it.type === 'outing') return drawScene(it);
    if (typeof Quest === 'object' && Quest.mine(it)) return Quest.draw(it, frame);
    // Grammar you got wrong opens its full card: the hook, what not to confuse it with and the examples are what you need then.
    if (it.type === 'exam' || (it.type === 'grammar' && ['order','fill'].includes(it.task))) {
      const tags = [], {inner,bar} = it.type === 'exam' ? examScreen(it,tags) : grammarScreen(it,tags);
      const head = it.gate ? `<div class="eyebrow">Open the door</div>${session.revealed ? '' : '<p>Put the parts in order to unlock it.</p>'}<div class="gate${session.revealed ? it.correct ? ' open' : ' shut' : ''}" aria-hidden="true"><i></i><i></i></div>` : `<div>${tags.join('')}</div>`;
      return frame(`${head}<div class="rail-drill">${inner.front}</div>${inner.back ? `${it.correct ? '' : Quest.ownHook(keyOf(it.type,it.x),appData.cards[keyOf(it.type,it.x)])}${inner.back}` : ''}`,bar);
    }
    if (it.type === 'conj') { const tags = [], {inner,bar} = conjScreen(it,tags); return frame(`<div class="rail-drill">${tags.join('')}${inner.front}</div>`,bar); }
    const {x,type} = it;
    if (it.mode === 'learn') {
      return frame(`<div class="eyebrow">New ${({vocab:'word',kanji:'kanji',grammar:'grammar point',part:'part'})[it.type]}</div>${lessonHtml(it)}`,learnBar);
    }
    const word = type === 'vocab', kanji = type === 'kanji';
    const front = word ? (it.task === 'read' ? x.w : x.r) : type === 'grammar' ? x.pattern : x.kanji;
    const ask = kanji || it.task === 'read' ? 'Recall a reading and the meaning.' :
      type === 'part' ? 'What does this part represent?' : 'What does this mean?';
    const reading = word ? x.r : kanji ? readings(x) : '';
    if (it.gap && !GL[it.gap[0]]) delete it.gap;   // its sentence hasn't loaded (a resumed session): the plain word will do
    const gloss = word ? x.m : type === 'grammar' ? x.meaning : x.keyword;
    const shown = session.revealed;
    const answer = shown && `<div class="rail-solution">
      ${reading ? `<div lang="ja">${reading!==front ? esc(reading) : ''} ${word ? sayBtn(sayText(x.w,x.r)) : ''}</div>` : ''}
      <b>${esc(gloss)}</b></div>${hookFor(it)}
      <details><summary>See the full card</summary>${backFor(it)}</details>`;
    if (it.gap) {
      return frame(`<div class="eyebrow">Word in a sentence</div>
        <div class="g-q gap" lang="ja">${shown ? glossHtml(it.gap[0]) : gapHtml(it.gap,x)}</div><p>${esc(it.gap[1])}</p>
        ${shown ? answer.replace('<div class="rail-solution">',`<div class="rail-solution"><div class="gap-word" lang="ja">${furiHtml(x.w,x.r)}</div>`) : `<p><b>Which word is missing? Say it in Japanese${bent(it.gap,x) ? ', in its dictionary form' : ''}.</b></p>${[...x.r].length > 1 ? `<p lang="ja" class="boss-kana">${esc([...x.r][0])}${'＿'.repeat([...x.r].length-1)}</p>` : ''}`}`,
        shown ? `<div class="row two partial"><button class="small-btn" id="gap-saw">I knew it once I saw it</button></div>
          <div class="row two"><button class="ans skip" data-g="1">Missed it</button><button class="ans good" data-g="3">Got it</button></div>`
          : '<div class="row one"><button class="ans reveal" id="a-reveal">Show answer</button></div>');
    }
    frame(`<div class="eyebrow">${it.still ? 'Still got it?' : ({vocab:'Word',kanji:'Kanji',part:'Component',grammar:'Grammar'})[type]}</div>
      <div class="rail-glyph" lang="ja" style="--letters:${Math.min(9,[...front].length)}">${word && it.task !== 'read' ? soundFront(x) : esc(front)}</div>
      ${shown ? answer : `<p>${ask}</p>${it.pic ? pictureFor(it) : (appData.cards[keyOf(type,x)]?.lapses || 0) >= 3 && pictureFor(it) ? '<button class="small-btn" id="path-hint">Show my picture <small>(see it again tomorrow)</small></button>' : ''}`}`,
      shown ? `${word && it.task === 'read' && !it.pic && !it.still && session.leg ? '<div class="row two partial"><button class="small-btn" id="only-reading">Only knew reading</button><button class="small-btn" id="only-meaning">Only knew meaning</button></div>' : ''}<div class="row two"><button class="ans skip" data-g="1">Missed it</button>
          <button class="ans good" data-g="3">Got it</button></div>` :
        '<div class="row one"><button class="ans reveal" id="a-reveal">Show answer</button></div>');
  }
  function drawScene(it) {
    const q = getQuestion(it);
    if (!q) { session.i++; return renderSession(); }
    const head = q.story ? `<div class="eyebrow">Clue ${it.index+1} of 3</div><h2>${esc(q.story.title)}</h2>
      <p>${esc(q.story.intro)}</p>${it.index ? `<details><summary>Earlier clues</summary>${q.story.clues.slice(0,it.index).map(c=>`<p>${esc(c.note)}</p>`).join('')}</details>` : ''}` :
      `<div class="eyebrow">${({image:'Picture quiz',sign:'In transit',office:'At work',nursery:'Nursery note',daily:'Around town',kanji:'Inside a kanji',own:'Your words in a sentence'})[q.kind]}</div>`;
    frame(`${head}${q.art ? `<div class="eve-art">${q.art}</div>` : `<p class="rail-ja" lang="ja">${q.tap ? glossHtml(q.ja) : jaHtml(q.ja)}</p>`}
      <h2>${esc(q.ask)}</h2>
      <div class="rail-choices">${it.order.map((idx,i)=>`<button data-outing="${i}" ${q.jp?'lang="ja"':''}>${Evening.choiceHtml(q,q.choices[idx])}</button>`).join('')}</div>`,'');
  }
  function answer(i) {
    const it = session?.queue[session.i];
    if (!session?.path || it?.type !== 'outing' || it.order[i] == null) return;
    const q = getQuestion(it), chosen = it.order[i];
    const day = q.story ? Evening.caseState() : NightState.current();
    if (q.story && (NIGHT_STORIES[day.story] !== q.story || (day.answers?.length || 0) !== it.index)) {
      // Another tab already answered that clue. Keep its first answer.
      return next();
    }
    Evening.record(q,chosen,q.story,it.index);
    day.trip = trip()+1;
    session.outcome = {correct:chosen===0,answer:q.choices[0],note:q.note,ja:q.ja,
      ending:q.story && it.index===2 ? q.story.ending : ''};
    next();
  }
  function finish() {
    if (session.leg || session.scene) return Quest.finish(frame);
    const result = session.outcome, goal = dayGoal(), quest = typeof Quest === 'object';
    const won = appData.settings.showJourney && typeof Rally === 'object' ? Rally.check() : [];
    if (won.length) saveData();
    const {n,earned} = journey(), win = session.recallWins;
    const stamp = appData.settings.showJourney && earned.find(s=>s[0]>n-(win?.fresh || 0));
    const memory = appData.settings.showJourney && session.souvenir;
    frame(`<div class="eyebrow">Trip complete</div>
      ${won.length ? Rally.won(won) : stamp ? `<div class="eve-art">${stationArt(STATIONS.indexOf(stamp))}</div><h2>Reached ${stamp[2]} station</h2>` : ''}
      ${result ? `<h2>${result.correct?'Correct!':'Answer'} · ${esc(result.answer)}</h2>
        <p>${esc(result.note)}</p>${result.ending ? `<p>${esc(result.ending)}</p>` : ''}` : ''}
      ${win?.example ? `<div class="rail-win">You remembered <b lang="ja">${esc(win.example)}</b> after ${win.best} day${win.best===1?'':'s'}.</div>` : ''}
      ${memory ? Evening.souvenir(memory) : ''}
      ${quest ? Quest.dots() : goalLine(goal)}
      <p role="status">${!storageOk ? 'Storage unavailable. Back up from More.' : quest ? 'You studied today: that counts. A full session unlocks the next scene.' : goal.reached ? 'Today’s goal is done. You can stop here.' : ''}</p>`,
      quest ? '<div class="row two"><button class="ans skip" id="s-finish">Done for now</button><button class="ans next" id="trip-again">Another 2 min</button></div>' : goal.reached ? '<div class="row two"><button class="ans skip" id="trip-again">One more</button><button class="ans next" id="s-finish">Done for today</button></div>'
        : '<div class="row two"><button class="ans skip" id="s-finish">Stop for now</button><button class="ans next" id="trip-again">Next trip</button></div>',true);
  }
  return {home,start,duePool,gapHtml,gapFor,readings,hookFor,pictureFor,dayGoal,draw,answer,finish,refresh,afterGrade,practiceCard,getQuestion,syncMessage};
})();
