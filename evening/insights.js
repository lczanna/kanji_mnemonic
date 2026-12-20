'use strict';

// One recorded outcome per scene per day. A later day's result supersedes the
// earlier one. Generated challenges still count as activity, never as scenes.
function nightInsightSummary(day = today(), scenes = typeof NIGHT_SCENES === 'undefined' ? [] : NIGHT_SCENES) {
  const { days = {}, solved = {} } = appData.night || {};
  const groups = [
    ['office', 'Work'], ['nursery', 'Nursery'], ['sign', 'Signs'],
    ['daily', 'Daily life'], ['kanji', 'Kanji']
  ].map(([kind, label]) => ({ kind, label, total: 0, tried: 0, right: 0 }));
  const latest = new Map(), weeks = [{ minutes: 0, count: 0 }, { minutes: 0, count: 0 }];
  let evenings = 0, shortcut = 0, active = 0;
  for (let ago = 0; ago < 90; ago++) {
    const d = days[addDays(day, -ago)];
    if (!d) continue;
    if (ago < 14 && Number.isInteger(d.minutes) && d.minutes >= 0 && d.minutes <= 1440) {
      const week = weeks[ago < 7 ? 0 : 1];
      week.minutes += d.minutes;
      week.count++;
    }
    let answered = false;
    for (const [id, score] of Object.entries(d.ids || {})) {
      if (score !== 1 && score !== 2) continue;
      answered = true;
      if (!latest.has(id)) latest.set(id, score);
    }
    if (answered) {
      active++;
      if (d.evening) evenings++;
      if (d.via) shortcut++;
    }
  }
  for (const week of weeks) week.avg = week.count ? week.minutes / week.count : null;
  const since = addDays(day, -89);
  const episodes = Object.values(solved).filter(d => d >= since && d <= day).length;
  const office = new Set();
  for (const s of scenes) {
    const g = groups.find(g => g.kind === s.kind);
    if (!g) continue;
    g.total++;
    if (latest.has(s.id)) g.tried++;
    if (latest.get(s.id) === 1) g.right++;
    if (g.kind === 'office' && BY_WORD[s.word]) office.add('v:' + s.word);
  }
  const mastered = [...office].filter(k => statusKey(k) === 'mastered').length;
  const recovered = Object.entries(appData.cards).filter(([k, c]) =>
    k.startsWith('v:') && c.lapses >= LEECH_LAPSES && c.recovered >= 2).length;
  const events = appData.events || [];
  const { cohort } = retentionSummary(events, day);

  // Snapshot of the very next review only. Comparing the same current cards
  // avoids a hypothetical chain of future successes, failures or early reviews.
  const end = addDays(day, 6), earliest = addDays(day, -45), latestStart = addDays(end, -45);
  const deferred = Object.values(appData.cards).filter(c =>
    c.reps > 0 && c.lastReview >= earliest && c.lastReview <= latestStart && c.due > end).length;
  const from = addDays(day, -29);
  const times = events.filter(e => e.day >= from && e.day <= day && e.first && !e.practice &&
    !e.retry && e.elapsed >= 1 && e.grade > 0 && Number.isFinite(e.ms) && e.ms > 0)
    .map(e => e.ms).sort((a, b) => a - b);
  const i = Math.floor(times.length / 2);
  const medianMs = times.length ? (times[i] + times[times.length - 1 - i]) / 2 : null;
  return { groups, evenings, active, shortcut, episodes, weeks, mastered, office: office.size, recovered,
    cohort, deferred, medianMs, timed: times.length };
}

function nightInsightsHtml() {
  const s = nightInsightSummary();
  const tried = s.groups.reduce((n, g) => n + g.tried, 0);
  const right = s.groups.reduce((n, g) => n + g.right, 0);
  const [now, prior] = s.weeks;
  const change = now.count && prior.count ? Math.round(now.avg - prior.avg) : null;
  const week = (w, label) => `<div><span>${label}</span><b>${w.count ? Math.round(w.avg) + ' min' : '—'}</b><small>${w.count}/7 days logged</small></div>`;
  const estimate = s.deferred && s.medianMs ? (s.deferred * s.medianMs / 60000).toFixed(1) : null;
  return `<section class="panel ni num" aria-label="Everyday Japanese">
    <div class="section-label">Everyday Japanese · Last 90 days</div>
    <h3>${tried ? `${right} of ${tried} ${tried === 1 ? 'scene' : 'scenes'} correct` : 'Try your first scene'}</h3>
    <p>Practice scores count each scene once. We use the first answer on the latest day you tried it.</p>
    <table aria-label="Practice by setting">
      <thead><tr><th scope="col">Setting</th><th scope="col">Correct</th><th scope="col">Tried / total</th></tr></thead>
      <tbody>${s.groups.map(g => `<tr><th scope="row">${g.label}
        <span class="ni-track" aria-hidden="true"><i style="width:${100 * g.right / (g.total || 1)}%"></i><i style="width:${100 * (g.tried - g.right) / (g.total || 1)}%"></i></span></th>
        <td>${g.tried ? g.right + '/' + g.tried : '—'}</td><td>${g.total ? g.tried + '/' + g.total : '—'}</td></tr>`).join('')}</tbody>
    </table>
    <div class="ni-strip">
      <div><b>${s.evenings}</b> active evening${s.evenings === 1 ? '' : 's'}</div>
      <div><b>${s.shortcut}</b> shortcut day${s.shortcut === 1 ? '' : 's'}</div>
      <div><b>${s.episodes}</b> episode${s.episodes === 1 ? '' : 's'} solved</div>
    </div>
    <p>${s.active} ${s.active === 1 ? 'day' : 'days'} with an answer. Evenings follow your study window. A shortcut day includes both a social pause launch and an answer.</p>
    <div class="ni-block">
      <div class="section-label">Your word deck · Current progress</div>
      <div class="ni-line">Work words mastered <b>${s.office ? s.mastered + '/' + s.office : '—'}</b></div>
      <div class="ni-line">Difficult words recovered <b>${s.recovered}</b></div>
      <div class="ni-line">Recalled after 30 days <b>${s.cohort.tested ? s.cohort.ok + '/' + s.cohort.tested : '—'}</b></div>
      <details><summary>What counts?</summary>
        <p>Work words are distinct words from office scenes with a matching deck card. Mastery means at least 21 days of estimated memory stability. Recovery takes two delayed unaided successes after at least ${LEECH_LAPSES} misses.</p>
        <p>The 30-day result uses the first full recall check 30–37 days after each logged lesson. ${s.cohort.tested} of ${s.cohort.eligible} eligible words checked.</p>
      </details>
    </div>
    <div class="ni-block">
      <div class="section-label">Social media · Daily average</div>
      ${now.count || prior.count ? `<div class="ni-weeks">${week(now, 'Last 7 days')}${week(prior, 'Previous 7 days')}</div>
        <p>${change == null ? 'Log a day in both weeks to compare.' : change === 0 ? 'No change to the nearest minute.' : `${Math.abs(change)} min ${change < 0 ? 'less' : 'more'} per logged day.`} Only days you entered count.</p>`
        : '<p>Optional. Log your social media minutes to compare two weeks. Missing days stay blank.</p>'}
      ${nightMinutesHtml()}
    </div>
    <details class="ni-block"><summary>Longer intervals · Next 7 days</summary>
      <p>With a 45-day limit, ${s.deferred} more ${s.deferred === 1 ? 'card would be due' : 'cards would be due'} between today and six days from now. We compare each card’s next review only.</p>
      ${estimate ? `<p><b>${estimate === '0.0' ? 'Under 0.1' : 'About ' + estimate} min</b> of work deferred, using your median of ${(s.medianMs / 1000).toFixed(1)} seconds over ${s.timed} scheduled review${s.timed === 1 ? '' : 's'} in the last 30 days. This estimates a shift in timing. Actual time saved is unknown.</p>`
        : !s.medianMs ? '<p>A time estimate needs timed reviews on later days.</p>' : ''}
    </details>
  </section>`;
}
