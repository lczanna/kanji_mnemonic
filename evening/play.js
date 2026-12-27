'use strict';

// Independent, finite practice. This code reads the deck and never grades,
// reschedules or creates a card. Only the ordinary study flow can earn stamps.
const Evening = (() => {
  if (typeof NightState === 'undefined' || typeof NIGHT_SCENES === 'undefined' ||
      typeof NIGHT_STORIES === 'undefined' || typeof NIGHT_STOPS === 'undefined' ||
      typeof NIGHT_PICTURES === 'undefined') return null;

  const routes = ['night','pause','discover','mystery','journal'];
  const labels = { sign:'At the station', nursery:'Nursery notes', office:'At work', daily:'Around town',
    kanji:'Inside a kanji', image:'Picture quiz', pairs:'Look-alikes', audio:'By ear', warm:'A familiar face' };
  const dialog = document.getElementById('night-dialog');
  let game = null, pending = '', pendingAuto = false, returnFocus, touch;
  const chapters = () => {
    const n = appData.night;
    const selected = n.days[today()]?.story;
    const next = NIGHT_STORIES.findIndex(s => !n.solved[s.id]);
    return selected ?? (next >= 0 ? next : Math.abs(daysBetween('2026-01-01', today())) % NIGHT_STORIES.length);
  };
  const pick = xs => xs[Math.floor(Math.random() * xs.length)];
  const title = k => k === 'mystery' ? 'Daily mystery' : k === 'discover' ? 'Discover' : k === 'journal' ? 'Travel journal' : 'Night mode';
  const icon = `<svg viewBox="0 0 92 64" width="92" height="64" aria-hidden="true">
    <circle cx="65" cy="23" r="18" fill="#ffe7a8"/><path fill="#7891bd" d="M0 53L32 23L49 38L60 32L92 57V64H0Z"/>
    <path fill="#e8f1f7" d="M20 34L32 23L45 35L37 32L33 35L29 31Z"/>
    <path fill="#37547f" d="M0 49L28 43L57 50L92 40V64H0Z"/>
    <path d="M6 17h9m-4-4v9m32-14h5m-2-3v6" stroke="#fbe2bb" stroke-linecap="round"/>
    <path fill="#172849" d="M0 53h92v11H0zM64 46h11v8H64zM77 43h10v11H77z"/>
    <path d="M66 50h6m8-3h4m-4 3h4M9 58h23m12 1h19" stroke="#ffcf87"/></svg>`;
  function home() {
    const active = NightState.inWindow(), story = NIGHT_STORIES[chapters()];
    const done = appData.night.days[today()]?.answers?.length === 3;
    return `<section class="eve-home${active ? ' is-evening' : ''}" aria-label="Evening practice">
      <button type="button" data-evening="night" class="eve-launch">
        <span><b>Night mode</b><small>One easy question · Stop anytime</small></span>${icon}
      </button>
      <div class="eve-links"><button data-evening="discover">Discover</button>
      <button data-evening="mystery" title="${esc(story.title)}">${done ? 'Case closed ✓' : 'Daily mystery'}</button>
      <button data-evening="journal">Journal</button></div></section>`;
  }

  function shortcutURL(hash) {
    const url = new URL(location.href);
    url.search = ''; url.hash = hash;
    return url.href;
  }
  function settings() {
    const st = appData.settings;
    return `<section class="panel stack" id="night-settings">
      <h3>Evening shortcuts</h3>
      <div class="eve-hours"><label>From<input type="time" id="night-from" value="${esc(st.nightFrom)}"></label>
      <label>Until<input type="time" id="night-to" value="${esc(st.nightTo)}"></label></div>
      <label class="eve-option"><input type="checkbox" id="night-auto" ${st.nightAuto ? 'checked' : ''}> Open Night mode on launch during these hours</label>
      <p class="plan-line">Local time. A study session in progress takes priority. Direct shortcuts work any time and leave a saved session ready to resume.</p>
      <div class="field"><label for="night-topic">Discovery mix</label>
        <select id="night-topic">${['mix',...Object.keys(labels).filter(x => x !== 'warm')].map(x =>
          `<option value="${x}" ${st.nightTopic === x ? 'selected' : ''}>${labels[x] || 'All topics'}</option>`).join('')}</select></div>
      <p class="plan-line">Copy a link for the Open URLs action in iPhone Shortcuts. Social pause starts one easy question and counts a shortcut day when you answer.</p>
      <div class="row-wrap">${routes.slice(0,4).map(k => `<button class="small-btn" data-copy-night="${k}">Copy ${k === 'pause' ? 'social pause' : title(k)}</button>`).join('')}</div>
      <div id="night-copy" class="plan-line" role="status"></div>
      <details><summary>Offer a kanji before scrolling</summary>
        <p class="plan-line">In Shortcuts, create an App automation for the social app you use most. Select Is Opened and Run Immediately. Limit it to your evening hours. Use Choose from Menu for “One kanji” (open the social pause link) or “Continue” (stop the shortcut).</p>
        <p class="plan-line">In Settings → Focus, schedule a Home Screen page with a Night mode shortcut where you normally tap your social app. This website has no access to Screen Time or other apps.</p>
        <a href="https://github.com/lczanna/kanji_mnemonic/blob/codex/kanji-retention-lab/evening/iphone.md" target="_blank" rel="noopener">iPhone setup and how to turn it off</a>
      </details>
    </section>`;
  }

  async function copyLink(k) {
    const url = shortcutURL(k), status = $('night-copy');
    try {
      await navigator.clipboard.writeText(url);
      status.textContent = `Copied ${k === 'pause' ? 'social pause' : title(k)} link.`;
    } catch {
      status.innerHTML = '<label>Select and copy this link<input aria-label="Shortcut link" readonly></label>';
      const input = status.querySelector('input');
      input.value = url; input.focus(); input.select();
    }
  }

  // Keep each mix short. Prefer unseen scenes, then misses, then the
  // least recently practised examples. A topic picker also works on demand.
  function scenes(filter) {
    const latest = new Map();
    for (const d of Object.keys(appData.night.days).sort()) {
      for (const [id, score] of Object.entries(appData.night.days[d].ids)) latest.set(id, { d, score });
    }
    const rank = s => {
      const h = latest.get(s.id);
      return !h ? '0' : (h.d === today() ? '3' : h.score === 2 ? '1' : '2') + h.d;
    };
    return shuffle(NIGHT_SCENES.filter(s => !filter || filter === s.kind)).sort((a, b) => rank(a).localeCompare(rank(b)));
  }
  // See the Agency for Cultural Affairs and Japan Foundation references in README.
  const origins = {
    月:'月 began as a drawing of a crescent moon. Trace the curve on the left.',
    山:'山 began as a picture of a mountain. Can you see the three peaks?',
    木:'木 began as a drawing of a tree. Trace the trunk, then the branches.',
    魚:'魚 began as a drawing of a fish. Picture it upright, with the tail at the bottom.',
    鳥:'鳥 began as a drawing of a bird. Look for the bird’s head at the top.'
  };
  // Readings of the picture quiz's words, so each choice can carry hiragana over kanji you don't know well yet.
  const WORD_READ = { 雪:'ゆき', 雨:'あめ', 犬:'いぬ', 馬:'うま', 花:'はな', 城:'しろ', 駅:'えき', 車:'くるま', 自動車:'じどうしゃ', 靴:'くつ', 袋:'ふくろ',
    電話:'でんわ', 切符:'きっぷ', 新聞:'しんぶん', 指輪:'ゆびわ', 鍵:'かぎ', 箱:'はこ', 万年筆:'まんねんひつ', 切手:'きって', 帽子:'ぼうし' };
  const readOf = w => WORD_READ[w] || NIGHT_PICTURES.find(p => p.word === w)?.reading || '';
  const choiceHtml = (q, c) => q.rd && q.rd[c] ? furiHtml(c, q.rd[c]) : esc(c);
  function imageQuiz(p) {
    return { id:'@image', kind:'image', art:p.art, ask:'Which word matches the picture?',
      choices:[p.word,...p.wrong], rd:Object.fromEntries([p.word,...p.wrong].map(w => [w, readOf(w)])), jp:true, note:`${p.word}（${p.reading}） · ${p.gloss} ${origins[p.word] || ''}`.trim() };
  }
  function pairQuiz(g) {
    const ks = g.kanji.filter(k => BY_KANJI[k] && g.tips?.[k]);
    const k = pick(ks.filter(k => appData.cards[k])) || pick(ks);
    return { id:'@pairs', kind:'pairs', ask:`Which kanji means “${BY_KANJI[k].keyword}”?`,
      choices:[k,...shuffle(ks.filter(x => x !== k)).slice(0,2)], jp:true, note:`${k} · ${g.tips[k]}` };
  }
  function audioQuiz(s) {
    return { ...s, id:'@audio', kind:'audio', sound:s.ja, ja:'', note:`${s.ja}　${s.note}` };
  }
  function discover(topic) {
    const pool = scenes();
    const pictures = shuffle(NIGHT_PICTURES).map(imageQuiz);
    const pairs = shuffle(LOOK.filter(g => g.kanji.filter(k => BY_KANJI[k] && g.tips?.[k]).length >= 2));
    const byEar = pool.filter(s => ['nursery','office','daily'].includes(s.kind) && s.ja.length <= 30);
    if (topic === 'image') return pictures.slice(0,5);
    if (topic === 'pairs') return pairs.length ? pairs.slice(0,5).map(pairQuiz) : fallbackPairs();
    if (topic === 'audio') return byEar.slice(0,5).map(audioQuiz);
    const custom = pool.filter(s => s.kind === topic);
    if (custom.length) return custom.slice(0,5);
    const curated = [pool[0], pool.find(s => s.kind !== pool[0].kind)];
    const spoken = !isQuiet() && byEar.find(s => !curated.includes(s));
    const other = pairs.length ? pairQuiz(pairs[0]) : fallbackPairs()[0];
    return [curated[0], pictures[0], other, curated[1], spoken ? audioQuiz(spoken) : pictures[1]];
  }
  function fallbackPairs() {
    return [
      ['未','末','not yet','The upper horizontal stroke is shorter in 未.'],
      ['土','士','soil','The bottom stroke is longer in 土.'],
      ['牛','午','cow','The middle stroke sticks up like a horn in 牛.'],
      ['日','目','eye','目 has two lines inside.'],
      ['大','犬','dog','Look for the dot on 犬.']
    ].map(([a,b,m,note],i) => ({ kind:'pairs', id:'@pairs', ask:`Which one means “${m}”?`,
      choices:i < 3 ? [a,b] : [b,a], note, jp:true }));
  }

  function easyThree() {
    // Favour familiar, recently successful words. A fresh device gets
    // simple picture prompts, with no lessons added to its schedule.
    const studiedWords = VOCAB.filter(v => appData.cards['v:' + v.w]?.reps && vform(v) === 'kanji' &&
      v.w !== v.r && v.r && v.w.length <= 5 && !v.ar?.length && v.m && !needsRepair(appData.cards['v:' + v.w]));
    const familiar = shuffle(studiedWords).sort((a, b) => recall(appData.cards['v:' + b.w]) - recall(appData.cards['v:' + a.w]));
    const list = [];
    for (const v of shuffle(familiar.slice(0,12)).slice(0,3)) {
      const wrong = VOCAB.find(w => w.w !== v.w && w.r !== v.r && w.r.length === v.r.length &&
        w.r[0] !== v.r[0] && w.w.length <= 5 && !(v.ar || []).includes(w.r));
      if (wrong) list.push({ id:'@warm', kind:'warm', ja:v.w, ask:'Which reading fits?',
        choices:[v.r,wrong.r], jp:true, note:`${v.w}（${v.r}） · ${v.m}` });
    }
    if (list.length < 3) {
      const known = DECK.filter(k => appData.cards[k.kanji]?.reps && !needsRepair(appData.cards[k.kanji]));
      const easy = shuffle(known).sort((a, b) => recall(appData.cards[b.kanji]) - recall(appData.cards[a.kanji]));
      for (const k of shuffle(easy.slice(0,12)).slice(0, 3 - list.length)) {
        const other = pick(DECK.slice(0,50).filter(x => x.keyword !== k.keyword));
        list.push({ id:'@warm', kind:'warm', ja:k.kanji, ask:'Which keyword goes with this card?',
          choices:[k.keyword,other.keyword], note:`${k.kanji} · ${k.keyword}` });
      }
    }
    for (const p of shuffle(NIGHT_PICTURES).filter(x => !list.some(q => q.ja === x.word))) {
      if (list.length === 3) break;
      list.push(imageQuiz(p));
    }
    return list;
  }


  function open(mode, via = false) {
    if (!routes.includes(mode)) return;
    if (progressGate()) { pending = mode; return; }
    if (session) {
      if (session.kind === 'sprint') return;
      closeSheet(); // keep the study queue and its position
    }
    if (!dialog.open) {
      returnFocus = document.activeElement;
      dialog.showModal();
      document.body.classList.add('in-night');
    }
    stopAudio();
    if (mode === 'pause') { mode = 'night'; via = true; }
    game = { mode, via, day:today(), index:0, correct:0, queue:[], topic:appData.settings.nightTopic || 'mix' };
    if (mode === 'journal') return journal();
    if (mode === 'mystery') {
      const day = caseState();
      const story = NIGHT_STORIES[day.story];
      game.story = story;
      game.queue = story.clues.map(c => ({ ...c, id:'@case' }));
      game.index = day.answers?.length || 0;
      game.correct = (day.answers || '').split('').filter(a => a === '0').length;
      if (game.index === game.queue.length) return finish();
    } else game.queue = mode === 'night' ? easyThree() : discover(game.topic);
    prompt();
  }
  function close() {
    stopAudio();
    dialog.close(); dialog.innerHTML = '';
    document.body.classList.remove('in-night');
    game = null;
    render();
    if (returnFocus?.id) $(returnFocus.id)?.focus({ preventScroll:true });
    else ($('study-now') || $('app').querySelector('[data-evening="night"]'))?.focus({ preventScroll:true });
  }
  function shell(body) {
    const { mode } = game;
    dialog.innerHTML = `<div class="eve-shell">
      <div class="eve-top">
        <div><span class="eve-orb" aria-hidden="true"></span>${title(mode)}</div>
        <button data-eve="close" id="night-close">Done</button>
      </div>
      ${!storageOk ? '<p role="alert">Device storage unavailable. Back up your progress from More.</p>' : ''}
      ${body}
    </div>`;
    dialog.scrollTop = 0;
    const heading = dialog.querySelector('h2');
    if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll:true }); }
  }
  function prompt() {
    const { mode, story, queue, index, topic } = game;
    const q = queue[index];
    game.order = shuffle(q.choices.map((_,i) => i));
    game.answer = null;
    game.ended = false;
    const dots = queue.map((item,i) => `<i class="${i === index ? 'now' : i < index ? 'past' : ''}"></i>`).join('');
    const options = mode === 'discover' ? `<select aria-label="Discovery topic" id="eve-topic">
      ${['mix',...Object.keys(labels).filter(x => x !== 'warm')].map(k =>
        `<option value="${k}" ${topic === k ? 'selected' : ''}>${k === 'mix' ? 'Mixed set' : labels[k]}</option>`).join('')}</select>` : '';
    shell(`<div class="eve-progress"><span>${mode === 'night' && !index ? 'Just one' :
      `${story ? 'Clue ' : ''}${index + 1} / ${queue.length}`}</span><div>${dots}</div>${options}</div>
      <article class="eve-sheet">
        ${story ? `<div class="eve-label">Café Tsuki · Case ${NIGHT_STORIES.indexOf(story)+1}</div>
          <h2>${esc(story.title)}</h2><p>${esc(story.intro)}</p>
          ${index ? `<details class="eve-previous"><summary>Earlier clues</summary>
              ${queue.slice(0,index).map(x => `<p lang="ja">${jaHtml(x.ja)}</p><small>${esc(x.note)}</small>`).join('')}</details>` : ''}`
          : `<div class="eve-label">${esc(labels[q.kind])}</div>`}
        ${q.art ? `<div class="eve-art" role="img" aria-label="Picture for this question">${q.art}</div>` : ''}
        ${q.sound ? `<div class="eve-sound"><button data-eve="play">▶ &nbsp; Listen</button>
          <button data-eve="text">Read instead</button>
          <button data-eve="quiet">🔇 Skip audio for ${QUIET_MIN} min</button></div>` : ''}
        ${q.ja ? `<div class="eve-ja${q.kind === 'warm' ? ' eve-big' : ''}" lang="ja">${jaHtml(q.ja)}</div>` : ''}
        ${story ? `<h3>${esc(q.ask)}</h3>` : `<h2>${esc(q.ask)}</h2>`}
        <div class="eve-choices${q.jp ? ' eve-jp' : ''}">
         ${game.order.map((orig,i) => `<button data-pick="${i}" ${q.jp ? 'lang="ja"' : ''}><span>${i+1}</span>${choiceHtml(q, q.choices[orig])}</button>`).join('')}
        </div>
        <div id="eve-feedback" aria-live="polite"></div>
      </article>
      <div id="eve-actions" class="eve-actions"><span>Practice only · Review dates stay the same</span></div>`);
  }
  // A single clue can end a study round. Carry the unfinished case to
  // the next active day even when the learner takes a few nights off.
  function caseState() {
    const day = NightState.current();
    if (day.story == null) {
      day.story = chapters();
      const prior = Object.entries(appData.night.days)
        .filter(([d,old]) => d < today() && old.story === day.story && old.answers)
        .sort(([a],[b]) => b.localeCompare(a))[0]?.[1];
      if (prior && prior.answers.length < 3 && !appData.night.solved[NIGHT_STORIES[day.story].id])
        day.answers = prior.answers;
    }
    return day;
  }
  function record(q, answer, story, index, via = false) {
    const ok = answer === 0;
    const day = NightState.current();
    day.start = 1;
    if (NightState.inWindow()) day.evening = 1;
    if (via) day.via = 1;
    const firstScene = ok && !day.ids[q.id] && !q.id.startsWith('@') && !appData.night.found[q.id];
    if (firstScene) appData.night.found[q.id] = today();
    day.ids[q.id] ||= ok ? 1 : 2;
    if (story) {
      day.story = NIGHT_STORIES.indexOf(story);
      day.answers = (day.answers || '').slice(0,index) + answer;
      if (index === story.clues.length - 1) appData.night.solved[story.id] ||= today();
    }
    return firstScene;
  }
  function answer(i) {
    if (!game || game.ended || game.mode === 'journal' || game.answer !== null || game.order[i] == null) return;
    const { queue, index, story, via, mode } = game;
    if (story && (game.day !== today() || (appData.night.days[today()]?.answers?.length || 0) > index))
      return open('mystery');
    const q = queue[index], answer = game.order[i], ok = answer === 0;
    game.answer = answer;
    if (ok) game.correct++;
    const firstScene = record(q, answer, story, index, via);
    saveData();
    dialog.querySelectorAll('[data-pick]').forEach((b,j) => {
      b.disabled = true;
      if (!game.order[j]) b.classList.add('right');
      else if (j === i) b.classList.add('wrong');
    });
    const complete = index + 1 === queue.length;
    $('eve-feedback').innerHTML = `<div class="eve-check"><b>${ok ? (firstScene ? 'Correct · +1 point' : 'Correct') : 'Answer · ' + esc(q.choices[0])}</b>
      <div>${esc(q.note)}</div>
      ${q.word ? `<div class="eve-term"><span lang="ja">${esc(q.word)} · ${esc(q.reading)}</span> ${esc(q.gloss)}</div>` : ''}</div>`;
    $('eve-actions').innerHTML = `<div class="eve-row">
      ${mode === 'night' && !index ? '<button class="eve-main" data-eve="close">Done for tonight</button><button data-eve="next">Two more</button>' :
        `<button class="eve-main" data-eve="next">${complete ? story ? 'Reveal the ending' : 'See results' : story ? 'Next clue' : 'Next'} →</button>`}
      </div>${mode === 'discover' ? '<span>Swipe left or tap to continue</span>' : ''}`;
    if (!storageOk) $('eve-feedback').insertAdjacentHTML('beforeend','<p role="alert">Device storage unavailable. Download a backup from More.</p>');
    $('eve-actions').querySelector('button').focus({ preventScroll:true });
    $('eve-actions').scrollIntoView({ block:'nearest' });
  }
  function next() {
    if (!game || game.ended || game.mode === 'journal' || game.answer == null) return;
    stopAudio();
    if (++game.index === game.queue.length) finish();
    else prompt();
  }
  function finish() {
    const { story, correct, queue, mode } = game;
    game.ended = true;
    const badge = story ? `Case ${NIGHT_STORIES.indexOf(story)+1} · Closed` :
      mode === 'night' ? 'Night round complete' : 'Discovery complete';
    shell(`<article class="eve-sheet eve-end">
      ${icon}<div class="eve-label">${badge}</div>
      <h2>${story ? esc(story.title) : 'おつかれさま'}</h2>
      ${story ? `<p>${esc(story.ending)}</p>` : ''}
      <p>${correct} of ${queue.length} correct. ${story ? 'Another case awaits tomorrow.' : 'Your next reviews stay on schedule.'}</p>
      <details class="eve-previous"><summary>Look back</summary>${queue.map(q => `<p>${esc(q.ja || q.ask)}</p>
        <b>${esc(q.choices[0])}</b><div>${esc(q.note)}</div>`).join('')}</details>
      <div class="eve-row"><button class="eve-main" data-eve="close">Done</button></div>
    </article>`);
  }


  // Journal pages unlock from actual delayed recalls. A recovered word
  // can earn a separate keepsake without changing any station thresholds.
  function souvenir(w) {
    const v = BY_WORD[w];
    if (!v) return '';
    const i = cardHash(w) % STATIONS.length;
    return `<figure class="eve-souvenir">
      <div class="eve-art">${stationArt(i)}</div>
      <figcaption>${STATIONS[i][2]} · ${esc(appData.night.memories[w])}<br>
        <b lang="ja">${esc(v.w)} · ${esc(v.r)}</b><br>${esc(v.m)}</figcaption>
    </figure>`;
  }
  function awards({ n, week, month }) {
    const { found, solved, memories } = appData.night;
    const scenes = Object.keys(found).length;
    const cases = NIGHT_STORIES.filter(c => solved[c.id]);
    const recovered = Object.keys(memories).length;
    const points = n + week + month + scenes + cases.length*3 + recovered*2;
    const badges = [
      ['旅', 'First stop', n, 'Recall a card on a later day'],
      ['街', 'City reader', scenes >= 5, 'Get five different scenes right'],
      ['謎', 'Detective', cases.length, 'Finish a case'],
      ['再', 'Comeback', recovered, 'Win back a difficult word'],
      ['月', 'A month later', month, 'Recall a card after 30 days'],
      ['都', 'Tokyo regular', cases.length >= 7, 'Finish seven cases']
    ];
    return `<section class="eve-sheet">
      <h3>Milestones · ${points} ${points === 1 ? 'point' : 'points'}</h3>
      <div class="eve-badges">${badges.map(([glyph,name,earned,hint]) =>
        `<div class="${earned ? 'won' : ''}"><b lang="ja">${glyph}</b>
          <strong>${earned ? '✓ ' : ''}${name}</strong><small>${hint}</small></div>`).join('')}</div>
      <details><summary>How points work</summary>
        <p>Each card can earn a point at each recall milestone (1, 7 and 30 days). Earn one per distinct scene answered correctly on the first try that day, two per recovered keepsake and three per completed case. Replays add no extra points.</p>
      </details>
      ${cases.length ? `<details><summary>Closed cases · ${cases.length}</summary>
        ${cases.map(c => `<details class="eve-previous"><summary>${esc(c.title)}</summary><p>${esc(c.intro)}</p>
          ${c.clues.map(q => `<p lang="ja">${jaHtml(q.ja)}</p><small>${esc(q.note)}</small>`).join('')}
          <p>${esc(c.ending)}</p></details>`).join('')}</details>` : ''}
    </section>`;
  }
  function journal(i) {
    const progress = journey();
    const { earned, next, n } = progress;
    if (i == null || !earned[i]) i = earned.length - 1;
    game.stop = i;
    const [limit, ja, place] = STATIONS[Math.max(0,i)];
    const town = NIGHT_STOPS[Math.max(0,i)];
    const notes = appData.night.notes, date = appData.night.arrivals[i];
    const words = Object.keys(appData.night.memories).filter(w => BY_WORD[w]).reverse();
    const term = (w, r, en) => `<div><b lang="ja">${esc(w)}</b> ${r === w ? '' : `<span lang="ja">${esc(r)}</span>`}<br>${esc(en)}</div>`;
    const translation = `<p>${esc(town.en)}</p>`;
    shell(`<div class="eve-progress"><span>${earned.length} of ${STATIONS.length} pages</span>
      <span>${next ? `Next page · ${next[2]}${next[0] > n ? ' +' + (next[0]-n) : ''}` : 'Route complete'}</span></div>
      <article class="eve-sheet eve-journal">
        <div class="eve-art">${stationArt(Math.max(0,i))}</div>
        <div class="eve-label">${i < 0 ? 'First stop · Preview' : `Stop ${i+1} · ${date ? esc(date) : 'Stamp earned'}`}</div>
        <h2><span lang="ja">${ja}</span> · ${place}</h2>
        ${i < 0 ? `<p>Recall one word or bare kanji on a later day without help in Study to unlock the first entry.</p>` :
          `<p>${esc(town.landmark)} · ${esc(town.fact)}</p>
          <div class="eve-terms">${term(town.food,town.reading,town.gloss)}${term(town.word,town.kana,town.meaning)}</div>
          <div class="eve-diary"><b lang="ja">${jaHtml(town.ja)}</b>
            ${i < 3 ? translation : `<details><summary>Translation</summary>${translation}</details>`}</div>
          <label for="eve-note">${i < 5 ? 'My travel note' : '旅の記録 · My note'}</label>
          <textarea maxlength="200" id="eve-note" rows="2">${esc(notes[i]?.text || '')}</textarea>
          <div class="eve-row"><button data-eve="save-note">Save note</button><span id="eve-saved" role="status"></span></div>`}
      </article>
      <section class="eve-sheet">
        <h3>Tokyo to Hakata</h3>
        <div class="eve-route">${STATIONS.map(([count,jp,name],j) => `<button data-stop="${j}" aria-pressed="${j === i}" ${earned[j] ? '' : 'disabled'}>
          <b lang="ja">${jp}</b>${name}<small>${earned[j] ? '✓ ' : ''}${count}</small></button>`).join('')}</div>
      </section>
      ${awards(progress)}
      <section class="eve-sheet"><h3>Words won back · ${words.length}</h3>
        <p>Recover a word after three or more misses by recalling it unaided on two later days. Keep up to 128 illustrated memories.</p>
        ${words.length ? `<select id="eve-memory" aria-label="Recovered word">${words.map(w => `<option>${esc(w)}</option>`).join('')}</select>
          <div id="eve-keepsake">${souvenir(words[0])}</div>` : ''}
      </section>`);
  }

  function route() {
    const k = location.hash.slice(1);
    if (!routes.includes(k)) return false;
    pending = k;
    try { history.replaceState(history.state, '', location.pathname + location.search); } catch { /* embedded web view */ }
    return true;
  }
  function ready() {
    if (SYNC.waiting || !DECK.length || dialog.open) return;
    if (pendingAuto && !waitingForExam) {
      pendingAuto = false;
      if (!pending && !SYNC.failed && !session && !parked && appData.settings.nightAuto && NightState.inWindow())
        pending = 'night';
    }
    if (!pending) return;
    const mode = pending;
    pending = '';
    pendingAuto = false;
    open(mode);
  }
  function boot() {
    const explicit = route();
    pendingAuto = !explicit;
    return explicit;
  }

  addEventListener('hashchange', () => {
    if (route()) {
      if (dialog.open) close();
      ready();
    }
  });
  document.addEventListener('click', e => {
    const button = e.target.closest('button');
    if (!button) return;
    if (button.dataset.copyNight) return copyLink(button.dataset.copyNight);
    if (button.dataset.evening) return open(button.dataset.evening);
  });
  document.addEventListener('change', e => {
    const el = e.target, st = appData.settings;
    if (el.id === 'night-auto') st.nightAuto = el.checked;
    else if (el.id === 'night-topic') st.nightTopic = el.value;
    else if (el.id === 'night-from' || el.id === 'night-to') {
      const key = el.id === 'night-from' ? 'nightFrom' : 'nightTo';
      if (!el.value || el.value === st[key === 'nightFrom' ? 'nightTo' : 'nightFrom']) {
        el.value = st[key];
        $('night-copy').textContent = 'Choose different start and end times.';
        return;
      }
      st[key] = el.value;
    } else return;
    appData.settingsAt = Date.now();
    saveData();
  });
  dialog.addEventListener('cancel', e => { e.preventDefault(); close(); });
  dialog.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!game || !b || b.disabled) return;
    if (b.dataset.pick != null) return answer(+b.dataset.pick);
    if (b.dataset.stop != null) return journal(+b.dataset.stop);
    switch (b.dataset.eve) {
      case 'close': return close();
      case 'next': return next();
      case 'play': return speak(game.queue[game.index].sound);
      case 'quiet':
        setQuiet(QUIET_MIN);
        // The rest of this set is read, not heard. This question falls through to its text.
        game.queue.slice(game.index + 1).forEach(q => { if (q.sound) { q.ja = q.sound; q.sound = ''; } });
      case 'text':
        stopAudio();
        b.closest('.eve-sound').innerHTML = `<div class="eve-ja" lang="ja">${jaHtml(game.queue[game.index].sound)}</div>`;
        return;
      case 'save-note':
        appData.night.notes[game.stop] = { text:$('eve-note').value.trim(), at:Date.now() };
        saveData();
        $('eve-saved').textContent = storageOk ? 'Saved' : 'Storage unavailable';
        return;
    }
  });
  dialog.addEventListener('change', e => {
    if (e.target.id === 'eve-topic') {
      game.topic = e.target.value;
      game.queue = discover(game.topic);
      game.index = game.correct = 0;
      stopAudio(); prompt();
    }
    if (e.target.id === 'eve-memory') $('eve-keepsake').innerHTML = souvenir(e.target.value);
  });
  dialog.addEventListener('keydown', e => {
    if (e.target.matches('input, textarea, select') || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (/^[123]$/.test(e.key)) answer(+e.key-1);
    if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
  });
  dialog.addEventListener('touchstart', e => {
    touch = e.touches.length === 1 && game?.mode === 'discover' && !game.ended && game.answer != null ? e.touches[0] : null;
  }, { passive:true });
  dialog.addEventListener('touchend', e => {
    if (!touch) return;
    const t = e.changedTouches[0], dx = touch.clientX-t.clientX, dy = Math.abs(touch.clientY-t.clientY);
    touch = null;
    if (dx > 64 && dx > 1.5*dy) next();
  }, { passive:true });
  function cancelPending() { pending = ''; pendingAuto = false; }
  return { boot, ready, cancelPending, scenes, imageQuiz, choiceHtml, caseState, record, home, settings, souvenir, open, isOpen:() => dialog.open };
})();

// Optional self-report. Blank deletes an entry, zero is a measured day.
function nightMinutesHtml() {
  return `<form id="night-minutes">
    <label>Day<select id="night-log-day">${Array.from({ length:14 }, (_,i) => {
      const d = addDays(today(),-i);
      return `<option value="${d}">${i === 0 ? 'Today' : d}</option>`;
    }).join('')}</select></label>
    <label>Minutes<input type="number" min="0" max="1440" step="1" inputmode="numeric" id="night-log-min" value="${appData.night.days[today()]?.minutes ?? ''}"></label>
    <button class="small-btn" type="submit">Save</button>
    <small id="night-log-msg" role="status">Use Screen Time. Clear the value to remove an entry.</small>
  </form>`;
}
document.addEventListener('change', e => {
  if (e.target.id === 'night-log-day') $('night-log-min').value = appData.night.days[e.target.value]?.minutes ?? '';
});
document.addEventListener('submit', e => {
  if (e.target.id !== 'night-minutes') return;
  e.preventDefault();
  if (progressGate()) return;
  const d = $('night-log-day').value;
  const day = appData.night.days[d] ||= { ids:{} };
  const value = $('night-log-min').value;
  day.minutes = value === '' ? null : Number(value);
  day.minutesAt = Date.now();
  saveData(); render();
  $('night-log-day').value = d; $('night-log-min').value = value;
  $('night-log-msg').textContent = !storageOk ? 'Storage unavailable' : value ? 'Saved' : 'Entry cleared';
});

