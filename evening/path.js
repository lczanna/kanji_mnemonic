'use strict';

// A small everyday session, independent of the exam planner. The entire
// queue, including the final scene, uses the normal pause/resume machinery.
const RailPath = (() => {
  const limit = 4;
  const trip = () => Math.max(0, ...Object.values(appData.night.days).map(d => d.trip || 0));
  const atNight = () => NightState.inWindow() || new Date().getHours() >= 19 || new Date().getHours() < 6;
  function home() {
    const { earned, next, n } = journey(), dest = next || STATIONS.at(-1);
    const done = !!appData.night.days[today()]?.trip;
    const paused = parked?.path;
    const sub = paused ? 'Pick up where you left off.' : done ? 'You’ve finished today’s trip.' :
      'Up to five questions. Take your time.';
    const stops = Math.min(earned.length, STATIONS.length-1);
    const previous = STATIONS[stops-1]?.[0] || 0;
    const fraction = next ? (n-previous)/(dest[0]-previous) : 1;
    const progress = appData.settings.showJourney ? `<div class="rail-line">
        <div class="rail-caption"><span>${next ? 'Next stop' : 'Arrived'} · <b lang="ja">${dest[1]}</b> ${dest[2]}</span>
        <span>${n ? n+(next ? ' / '+dest[0] : '') : 'One recall away'}</span></div>
        <div class="rail-track" role="progressbar" aria-label="Cards recalled on a later day" aria-valuemin="0" aria-valuemax="${Math.max(n,dest[0])}" aria-valuenow="${n}">
          <i style="width:${fraction*100}%"></i>
        </div></div>` : '';
    return `<section class="rail-home" lang="en">
      <header><b><span lang="ja">旅</span> Kanji</b><button id="path-more">More <span aria-hidden="true">···</span></button></header>
      <div class="rail-body">
        <div class="rail-art">${railArt(stops,atNight())}</div>
        ${progress}
        <div class="rail-start">
          <h1>${paused ? 'Welcome back' : done ? 'Nicely done' : 'A little Japanese'}</h1>
          <p>${sub}</p>
        </div>
        <button id="${paused?'go-resume':'study-now'}" class="rail-cta">Study now <span aria-hidden="true">→</span></button>
        ${parked && !paused ? '<button class="rail-one" id="go-resume">Resume previous session</button>' :
          '<button class="rail-one" data-evening="night"><span aria-hidden="true">☾</span> Just one question</button>'}
        ${paused ? '' : typeof grammarToSort === 'function' && grammarToSort().length ? `<button class="rail-one" id="go-gtriage">Sort ${grammarToSort().length} N4 grammar points you may know</button>`
          : typeof wordsToSort === 'function' && wordsToSort().length ? `<button class="rail-one" id="go-wtriage">Sort ${wordsToSort().length} words you may know</button>` : ''}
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
    const task = type === 'vocab' ? (vform(x) === 'kanji' ? 'read' : 'meaning') :
      type === 'grammar' ? 'pattern' : type;
    return {type,x,task,mode:'quiz'};
  }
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
  function ending(pool) {
    const serial = trip();
    const pictures = NIGHT_PICTURES;
    if (serial % 3 === 1) {
      const day = Evening.caseState();
      const index = day.answers?.length || 0;
      if (index < 3) return {kind:'case', id:NIGHT_STORIES[day.story].id, index};
    }
    if (serial % 3 === 2) {
      const i = (cardHash(today())+Math.floor(serial/3)) % pictures.length;
      return {kind:'picture', id:pictures[i].word};
    }
    const scenes = Evening.scenes(), seen = appData.night.days[today()]?.ids || {};
    const due = new Set(pool.map(r=>r.key));
    const pick = scenes.find(s=>!seen[s.id] && due.has('v:'+s.word)) || scenes[0];
    return {kind:'scene', id:pick.id};
  }
  function getQuestion(it) {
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
      if (j<i || item.type==='outing' || item.type==='conj') return true;
      const c = appData.cards[keyOf(item.type,item.x)];
      return item.mode==='learn' ? !c : c && c.due <= t && (!c.reps || c.lastReview !== t);
    });
    if (session.queue[i] === queue[i]) return true;
    session.revealed = false;
    session.shownAt = Date.now();
    return false;
  }
  function afterGrade(g) {
    if (g === 1 && ++session.missed >= 2) {
      session.queue = session.queue.filter((row,j)=>j<=session.i || row.type === 'outing');
    }
  }
  function frame(content, bar, end = false) {
    const {i,queue} = session;
    const step = queue[i], pending = step?.mode === 'learn' ? 1 : 0;
    const total = queue.length+pending;
    $('sheet').innerHTML = `<div class="sheet-inner rail-round" lang="en">
      ${end ? '' : `<div class="sheet-top">
        <button class="small-btn" id="s-close">Pause</button>
        <div class="rail-dots" aria-hidden="true">${Array.from({length:total},(_,j)=>`<i class="${j<i?'past':j===i?'here':''}"></i>`).join('')}</div>
        <small>${i+1} of ${total}</small></div>`}
      <section class="rail-card">${content}</section></div>`;
    $('sheet').scrollTop = 0;
    $('answer-bar').innerHTML = bar;
  }
  function draw(it) {
    if (it.type === 'outing') return drawScene(it);
    if (it.type === 'conj') { const tags = [], {inner,bar} = conjScreen(it,tags); return frame(`<div class="rail-drill">${tags.join('')}${inner.front}</div>`,bar); }
    const {x,type} = it;
    if (it.mode === 'learn') {
      return frame(`<div class="eyebrow">One new card</div>${backFor(it)}`,learnBar);
    }
    const word = type === 'vocab', kanji = type === 'kanji';
    const front = word ? (it.task === 'read' ? x.w : x.r) : type === 'grammar' ? x.pattern : x.kanji;
    const ask = kanji || it.task === 'read' ? 'Recall a reading and the meaning.' :
      type === 'part' ? 'What does this part represent?' : 'What does this mean?';
    const reading = word ? x.r : kanji ? [...x.on,...x.kun].join(' · ') : '';
    const gloss = word ? x.m : type === 'grammar' ? x.meaning : x.keyword;
    const shown = session.revealed;
    const answer = shown && `<div class="rail-solution">
      ${reading && reading!==front ? `<div lang="ja">${esc(reading)}</div>` : ''}
      <b>${esc(gloss)}</b></div>
      <details><summary>See the full card</summary>${backFor(it)}</details>`;
    frame(`<div class="eyebrow">${({vocab:'Word',kanji:'Kanji',part:'Component',grammar:'Grammar'})[type]}</div>
      <div class="rail-glyph" lang="ja" style="--letters:${Math.min(9,[...front].length)}">${esc(front)}</div>
      ${shown ? answer : `<p>${ask}</p>`}`,
      shown ? `<div class="row two"><button class="ans skip" data-g="1">Missed it</button>
          <button class="ans good" data-g="3">Got it</button></div>` :
        '<div class="row one"><button class="ans reveal" id="a-reveal">Show answer</button></div>');
  }
  function drawScene(it) {
    const q = getQuestion(it);
    if (!q) { session.i++; return renderSession(); }
    const head = q.story ? `<div class="eyebrow">Clue ${it.index+1} of 3</div><h2>${esc(q.story.title)}</h2>
      <p>${esc(q.story.intro)}</p>${it.index ? `<details><summary>Earlier clues</summary>${q.story.clues.slice(0,it.index).map(c=>`<p>${esc(c.note)}</p>`).join('')}</details>` : ''}` :
      `<div class="eyebrow">${({image:'Picture quiz',sign:'In transit',office:'At work',nursery:'Nursery note',daily:'Around town',kanji:'Inside a kanji'})[q.kind]}</div>`;
    frame(`${head}${q.art ? `<div class="eve-art">${q.art}</div>` : `<p class="rail-ja" lang="ja">${esc(q.ja)}</p>`}
      <h2>${esc(q.ask)}</h2>
      <div class="rail-choices">${it.order.map((idx,i)=>`<button data-outing="${i}" ${q.jp?'lang="ja"':''}>${esc(q.choices[idx])}</button>`).join('')}</div>`,'');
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
    const result = session.outcome;
    const {n,earned} = journey(), win = session.recallWins;
    const stamp = appData.settings.showJourney && earned.find(s=>s[0]>n-(win?.fresh || 0));
    const memory = appData.settings.showJourney && session.souvenir;
    frame(`<div class="eyebrow">Trip complete</div>
      ${stamp ? `<div class="eve-art">${stationArt(STATIONS.indexOf(stamp))}</div><h2>${stamp[2]} stamp earned</h2>` : ''}
      ${result ? `<h2>${result.correct?'Correct!':'Answer'} · ${esc(result.answer)}</h2>
        <p>${esc(result.note)}</p>${result.ending ? `<p>${esc(result.ending)}</p>` : ''}` : ''}
      ${win?.example ? `<div class="rail-win">You remembered <b lang="ja">${esc(win.example)}</b> after ${win.best} day${win.best===1?'':'s'}.</div>` : ''}
      ${memory ? Evening.souvenir(memory) : ''}
      <p role="status">${storageOk ? 'That’s enough for today.' : 'Storage unavailable. Back up from More.'}</p>`,
      '<div class="row one"><button class="ans next" id="s-finish">Done</button></div>',true);
  }
  return {home,start,draw,answer,finish,refresh,afterGrade,practiceCard,getQuestion,syncMessage};
})();
