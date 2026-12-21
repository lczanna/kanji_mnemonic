'use strict';

// The stamp rally (スタンプラリー): stamps of places in Japan, kept on a map. City stamps come from right answers in
// total (about one a week at the daily goal), skill stamps from one skill each, legend stamps from the big milestones.
// A stamp, once earned, is kept for good (appData.rally: id → the day it was earned), whatever happens to the numbers
// behind it. Places and thresholds: data/rally.json; pictures: tools/gen_rally.py.
const Rally = (() => {
  let stamps = [];
  const TIERS = { city: 'City stamps · right answers in total', skill: 'Skill stamps · one skill each', legend: 'Legend stamps' };
  const solid = (c, days = 21) => (c.stability || 0) >= days;
  const cardsOf = pred => Object.entries(appData.cards).filter(([k, c]) => pred(k) && (c.reps || 0) >= 1);
  const HAVE = {
    city: () => appData.stats.correctReviews || 0,
    nikko: () => cardsOf(k => !!BY_KANJI[k]).filter(([, c]) => solid(c)).length,
    kanazawa: () => GRAMMAR.filter(g => g.jl === 'n4' && (appData.cards['g:' + g.id]?.reps || 0) >= 1).length,
    matsumoto: () => Object.entries(appData.conj || {}).filter(([k]) => !k.startsWith('t:')).reduce((a, [, x]) => a + (x.ok || 0), 0),
    sendai: () => new Set([...Object.keys(appData.history), ...Object.keys(appData.studySec || {}), ...Object.keys(appData.night?.days || {})].filter(studied)).size,
    sapporo: () => cardsOf(k => k.startsWith('v:')).filter(([, c]) => solid(c)).length,
    nagasaki: () => Object.entries(appData.practice || {}).filter(([id, r]) => id.startsWith('rd') && r.ok).length,
    naha: () => Object.entries(appData.practice || {}).filter(([id, r]) => !id.startsWith('rd') && r.ok).length,
    fuji: () => +(appData.mocks || []).some(m => m.lk + m.rd + m.ls >= 95 && Math.min(m.lk, m.rd, m.ls) >= 19),
    miyajima: () => cardsOf(k => !!BY_KANJI[k]).length,
    shiretoko: () => cardsOf(k => k.startsWith('v:')).filter(([, c]) => solid(c)).length,
  };
  const have = s => (HAVE[s.id] || HAVE[s.tier] || (() => 0))();
  const earned = s => !!(appData.rally || {})[s.id];
  function load(list) { if (Array.isArray(list) && list.length) stamps = list; }
  const ready = () => stamps.filter(s => !earned(s) && have(s) >= s.need);
  // Award what has been reached (at the end of a trip, so each stamp gets its moment). Returns the stamps newly earned (the first run hands over the ones past work already paid for).
  function check() {
    const fresh = [];
    for (const s of stamps) if (!earned(s) && have(s) >= s.need) { appData.rally = Object.assign({}, appData.rally, { [s.id]: today() }); fresh.push(s); }
    return fresh;
  }
  // The stamp to aim for: the closest unearned one, by share done.
  function next() {
    const open = stamps.filter(s => !earned(s) && have(s) < s.need).map(s => ({ s, h: have(s) }));
    if (!open.length) return null;
    open.sort((a, b) => b.h / b.s.need - a.h / a.s.need);
    const { s, h } = open[0];
    return { s, have: h, left: s.need - h };
  }
  const count = () => stamps.filter(earned).length;
  const img = (s, cls = '') => `<img class="rally-stamp ${earned(s) ? '' : 'off'} ${cls}" src="images/rally/${s.id}.jpg" alt="${esc(s.en)} stamp" loading="lazy">`;
  function line() {
    if (!stamps.length) return '';
    const waiting = ready().length;
    if (waiting) return `<button class="rally-line" id="go-rally"><span class="rail-caption"><span><b>${waiting} stamp${waiting === 1 ? '' : 's'} waiting</b> · finish a trip to collect</span><span>${count()}/${stamps.length} ›</span></span><span class="rail-track"><i style="width:100%"></i></span></button>`;
    const n = next();
    if (!n) return `<button class="rally-line" id="go-rally"><span><b>All ${stamps.length} stamps collected</b></span><span>Map ›</span></button>`;
    const pct = Math.max(3, Math.min(100, n.have / n.s.need * 100));
    return `<button class="rally-line" id="go-rally" aria-label="Stamp map">
      <span class="rail-caption"><span>Next stamp · <b lang="ja">${esc(n.s.jp)}</b> ${esc(n.s.en)}</span><span>${n.left.toLocaleString()} to go · ${count()}/${stamps.length} ›</span></span>
      <span class="rail-track"><i style="width:${pct}%"></i></span></button>`;
  }
  function won(list) {
    return list.map(s => `<div class="rally-won">${img(s, 'thunk')}<h2><span lang="ja">${esc(s.jp)}</span> ${esc(s.en)} stamp earned</h2><p class="rally-post" lang="ja">${jaHtml(s.ja)}</p><p class="muted">${esc(s.note)}</p></div>`).join('');
  }
  // One place: the stamp, what it is for, how far along you are, and its postcard line (kept sealed until earned).
  function detail(id) {
    const s = stamps.find(x => x.id === id), box = $('rally-detail');
    if (!s || !box) return;
    const got = earned(s), h = Math.min(have(s), s.need), left = s.need - h, waiting = !got && left <= 0;
    const pace = s.tier === 'city' && typeof RailPath === 'object' ? Math.ceil(left / Math.max(12, RailPath.dayGoal().goal * 0.8)) : 0;
    const tier = { city: 'City stamp', skill: 'Skill stamp', legend: 'Legend stamp' }[s.tier];
    box.innerHTML = `<div class="rally-card ${got ? 'got' : ''}"><button class="rally-x" id="rally-x" aria-label="Close">×</button>
      ${img(s, got ? 'thunk' : '')}
      <div><small>${tier}</small><h3><span lang="ja">${esc(s.jp)}</span> ${esc(s.en)}</h3>
      ${got ? `<p><b>Earned ${esc(appData.rally[s.id])}</b> for ${s.need.toLocaleString()} ${esc(s.what)}.</p>
          <p class="rally-post" lang="ja">${jaHtml(s.ja)} ${typeof sayBtn === 'function' ? sayBtn(s.ja) : ''}</p><p class="muted">${esc(s.note)}</p>`
        : `<p>${waiting ? '<b>Ready!</b> Finish a trip to collect it.' : `<b>${left.toLocaleString()} to go</b> · ${h.toLocaleString()} / ${s.need.toLocaleString()} ${esc(s.what)}${pace ? ` · about ${pace} day${pace === 1 ? '' : 's'} at your daily goal` : ''}`}</p>
          <span class="rail-track"><i style="width:${h / s.need * 100}%"></i></span>
          <p class="muted">🔒 A postcard from ${esc(s.en)} is sealed inside.</p>`}</div></div>`;
    box.hidden = false;
    $('rally-x').onclick = () => { box.hidden = true; };
  }
  function open() {
    if (!stamps.length) return;
    const row = s => { const h = Math.min(have(s), s.need), got = earned(s);
      return `<div class="rally-row ${got ? 'got' : ''}" data-rally="${s.id}">${img(s)}<div><b><span lang="ja">${esc(s.jp)}</span> ${esc(s.en)}</b>
        <small>${got ? `Earned ${esc(appData.rally[s.id])}` : have(s) >= s.need ? 'Ready: finish a trip to collect it' : `${h.toLocaleString()} / ${s.need.toLocaleString()} ${esc(s.what)}`}</small>
        ${got ? '' : `<span class="rail-track"><i style="width:${h / s.need * 100}%"></i></span>`}</div></div>`; };
    $('modal-body').innerHTML = `<div class="stack rally">
      <div class="row-wrap" style="justify-content:space-between"><h2>Stamp map · ${count()}/${stamps.length}</h2><button class="small-btn" id="modal-close">Close</button></div>
      <div class="rally-frame"><div class="rally-map" id="rally-map"><div class="rally-canvas" id="rally-canvas"><img src="images/rally/map.jpg" alt="Map of Japan">
        ${stamps.map(s => `<span class="rally-pin ${s.tier} ${earned(s) ? 'got' : ''}" data-rally="${s.id}" style="left:${s.x}%;top:${s.y}%">${img(s)}<em><span lang="ja">${esc(s.jp)}</span> ${esc(s.en)}</em></span>`).join('')}</div></div>
        <div class="rally-zoom"><button id="rally-out" aria-label="Zoom out">−</button><button id="rally-in" aria-label="Zoom in">＋</button></div>
        <div id="rally-detail" hidden></div></div>
      <div class="muted" style="font-size:13px">Tap a place to see its stamp and what it takes. Tap the map or ＋ to zoom in. Bright pins are stamps you have; hollow ones are still to earn. Stamps are never lost.</div>
      ${Object.entries(TIERS).map(([t, title]) => `<div class="section-label">${esc(title)}</div>${stamps.filter(s => s.tier === t).map(row).join('')}`).join('')}
    </div>`;
    $('modal').hidden = false;
    // Zoom: 1×, 2.5× and 5×, keeping the tapped point (or the centre) where it was. Places show their stamp and name from 2.5×.
    const box = $('rally-map'), canvas = $('rally-canvas'), LEVELS = [1, 2.5, 5];
    let z = 0;
    const zoom = (to, fx = 0.5, fy = 0.5, px = box.clientWidth / 2, py = box.clientHeight / 2) => {
      z = Math.max(0, Math.min(LEVELS.length - 1, to));
      canvas.style.width = LEVELS[z] * 100 + '%';
      canvas.className = 'rally-canvas z' + z;
      box.scrollLeft = fx * canvas.clientWidth - px; box.scrollTop = fy * canvas.clientHeight - py;
    };
    const at = () => [(box.scrollLeft + box.clientWidth / 2) / canvas.clientWidth, (box.scrollTop + box.clientHeight / 2) / canvas.clientHeight];
    $('rally-in').onclick = () => zoom(z + 1, ...at());
    for (const row of document.querySelectorAll('.rally-row')) row.onclick = () => { detail(row.dataset.rally); $('modal-body').scrollTop = 0; $('modal').scrollTop = 0; };
    $('rally-out').onclick = () => zoom(z - 1, ...at());
    canvas.onclick = e => { const pin = e.target.closest('[data-rally]'); if (pin) return detail(pin.dataset.rally); if (z >= LEVELS.length - 1) return; const r = canvas.getBoundingClientRect(), b = box.getBoundingClientRect();
      zoom(z + 1, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, e.clientX - b.left, e.clientY - b.top); };
  }
  return { load, check, next, count, line, won, open, get stamps() { return stamps; } };
})();
