'use strict';

// Separate from graded review history. One bounded sync document holds the
// first result per scene per local day, 16 journal entries and the casebook.
const NightState = (() => {
  const validDay = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d);
  const blank = () => ({ days: {}, solved: {}, found: {}, notes: {}, memories: {}, arrivals: {} });
  function merge(...copies) {
    const n = blank(), from = addDays(today(), -89);
    for (const source of copies) {
      if (!source) continue;
      for (const [d, day] of Object.entries(source.days || {})) {
        if (!validDay(d) || d < from || d > addDays(today(), 1) || !day) continue;
        const dest = n.days[d] ||= { ids: {} };
        for (const key of ['start', 'evening', 'via', 'intro']) if (day[key]) dest[key] = 1;
        if (Number.isSafeInteger(day.trip) && day.trip > 0) dest.trip = Math.max(dest.trip || 0, day.trip);
        for (const [id, value] of Object.entries(day.ids || {})) {
          if ((/^@(warm|pairs|image|audio|case)$/.test(id) || NIGHT_SCENES.some(s => s.id === id)) && (value === 1 || value === 2)) {
            // On simultaneous attempts across devices keep the more conservative result.
            dest.ids[id] = Math.max(dest.ids[id] || 0, value);
          }
        }
        if (Number.isFinite(day.minutesAt) && day.minutesAt > (dest.minutesAt || 0)) {
          dest.minutesAt = day.minutesAt;
          dest.minutes = Number.isInteger(day.minutes) && day.minutes >= 0 && day.minutes <= 1440 ? day.minutes : null;
        }
        if (Number.isInteger(day.story) && day.story >= 0 && day.story < NIGHT_STORIES.length) {
          if (dest.story == null || day.story < dest.story) {
            dest.story = day.story;
            dest.answers = '';
          }
          if (day.story === dest.story && typeof day.answers === 'string' && /^[012]{1,3}$/.test(day.answers)
              && day.answers.length > dest.answers.length) dest.answers = day.answers;
        }
      }
      for (const [id, date] of Object.entries(source.solved || {})) {
        if (NIGHT_STORIES.some(s => s.id === id) && validDay(date) && (!n.solved[id] || date < n.solved[id])) n.solved[id] = date;
      }
      for (const {id} of NIGHT_SCENES) {
        const date = source.found?.[id];
        if (validDay(date) && (!n.found[id] || date < n.found[id])) n.found[id] = date;
      }
      for (let i = 0; i < STATIONS.length; i++) {
        const note = source.notes?.[i], stamp = source.arrivals?.[i];
        if (note && typeof note.text === 'string' && Number.isFinite(note.at) && note.at > (n.notes[i]?.at || 0))
          n.notes[i] = { text: note.text.slice(0, 200), at: note.at };
        if (validDay(stamp) && (!n.arrivals[i] || stamp < n.arrivals[i])) n.arrivals[i] = stamp;
      }
      for (const [w, date] of Object.entries(source.memories || {})) {
        if (/^[\u3040-\u30ff\u3400-\u9fff々ー]{1,32}$/.test(w) && validDay(date) &&
            (!n.memories[w] || date < n.memories[w])) n.memories[w] = date;
      }
    }
    n.memories = Object.fromEntries(Object.entries(n.memories).sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0])).slice(0, 128));
    return n;
  }
  function current() {
    const d = today(), n = appData.night;
    if (!n.days[d]) {
      for (const old in n.days) if (old < addDays(d, -89)) delete n.days[old];
      n.days[d] = { ids: {} };
    }
    return n.days[d];
  }
  function recordRecovery(c, it, event) {
    if (it.type !== 'vocab' || !it.x || !event.first || event.practice || !event.correct || event.hint ||
        event.mode !== 'recall' || !(event.elapsed >= 1) || !(c.lapses >= LEECH_LAPSES) || c.recovered !== 2) return;
    const w = it.x.w;
    if (!appData.night.memories[w] && Object.keys(appData.night.memories).length < 128) {
      appData.night.memories[w] = today();
      if (session?.kind === 'study') session.souvenir = w;
    }
  }
  function recordStop(c) {
    // Called just before a card gains its first stamp. Existing progress is
    // still available in the album even when we don't know the arrival date.
    if (c.stamp) return;
    const next = Object.values(appData.cards).reduce((n, x) => n + Number(!!x.stamp), 1);
    const i = STATIONS.findIndex(s => s[0] === next);
    if (i >= 0) appData.night.arrivals[i] ||= today();
  }
  function inWindow(date = new Date()) {
    const clock = date.toTimeString().slice(0, 5);
    const { nightFrom: start, nightTo: end } = appData.settings;
    return start <= end ? clock >= start && clock < end : clock >= start || clock < end;
  }
  return { blank, merge, current, recordRecovery, recordStop, inWindow };
})();

