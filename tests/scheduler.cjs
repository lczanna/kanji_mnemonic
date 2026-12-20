// node tests/scheduler.cjs  —  tests the actual, self-contained app without a browser.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const html = fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf8');
const legacy = html.match(/const FSRS = \{[\s\S]*?\n\};/);
const modern = html.match(/const FSRS6 = [\s\S]*?\/\/ =+ End scheduler comparison =+/);
assert.ok(legacy && modern, 'Find both scheduler implementations');
const { FSRS, FSRS6, compareSchedulers } = vm.runInNewContext(
  [legacy[0], modern[0], '({ FSRS, FSRS6, compareSchedulers })'].join('\n')
);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-10, a + ' differs from ' + b);

// Fixed values from an independent calculation using the FSRS-6 equations.
// Includes a lapse, a same-day review and all four grades.
let s = FSRS6.initS(3), d = FSRS6.initD(3);
near(s, 2.3065);
near(d, 2.118103970459015);
for (const [days, g, p, nextS, nextD] of [
  [1, 3, 0.9468474993825461, 7.315300744077282, 2.1112142357853942],
  [4, 2, 0.9359576133158314, 16.86171709570805, 4.7482847615945705],
  [12, 1, 0.921628836656791, 1.739173785153865, 8.259025282096593],
  [0, 3, 1.0, 1.762039201430044, 8.245994626111333],
  [1, 4, 0.9340630237167405, 4.659943052555739, 7.645116136105003]
]) {
  const r = FSRS6.R(days, s);
  near(r, p);
  s = FSRS6.nextS(d, s, r, g, days);
  d = FSRS6.nextD(d, g);
  near(s, nextS);
  near(d, nextD);
}
near(FSRS6.R(35, 35), 0.9);
assert.equal(FSRS6.interval(35, 0.9), 35);
assert.ok(FSRS6.interval(35, 0.95) < 35);
assert.equal(FSRS6.initD(4), 1);
assert.equal(FSRS6.nextS(3, 100, 1, 2, 0), 100);
assert.deepEqual(FSRS6.withWeights(Array(21).fill(NaN)).w, FSRS6.w);

const item = (at, extra = {}) => ({
  id: String(at), at, key: 'v:確認', first: true, elapsed: 1, grade: 3, mode: 'recall', ...extra
});
assert.equal(compareSchedulers([]).fsrs6, null);
const early = compareSchedulers([
  item(8, { grade: 1 }), item(1, { elapsed: null }), item(8, { grade: 1 }),
  item(2, { grade: 0 }), item(3, { first: false }), item(4, { practice: true }),
  item(5, { mode: 'learn' }), item(6, { key: 'v:別' }), item(7, { retry: true }),
  item(9, { task: 'meaningCheck' }), item(10, { task: 'audit30' })
]);
assert.equal(early.n, 1);
assert.equal(early.trainN, 0);
assert.equal(early.personal, null);
assert.equal(early.weights, null);
for (const [m, score] of [[FSRS, early.fsrs45], [FSRS6, early.fsrs6]]) {
  const p = m.R(1, m.initS(3));
  near(score.pred, p);
  near(score.actual, 0);
  near(score.loss, -Math.log(1 - p));
  near(score.brier, p * p);
}

// Only the first 160 delayed attempts affect fitted parameters. Flip all
// 40 held-out answers and verify that predictions and scores react correctly.
const initial = Array.from({ length: 200 }, (_, i) => item(i, { key: 'v:' + i, elapsed: null }));
const attempts = initial.map((e, i) => item(i + 200, { key: e.key, grade: i < 160 && i % 3 === 0 ? 1 : 3 }));
const history = initial.concat(attempts);
const before = JSON.stringify(history);
const a = compareSchedulers(history);
const b = compareSchedulers(history.map(e => e.at >= 360 ? { ...e, grade: 1 } : e));
assert.equal(JSON.stringify(history), before);
assert.equal(a.trainN, 160);
assert.equal(a.n, 40);
assert.equal(a.personal.actual, 1);
assert.equal(b.personal.actual, 0);
assert.deepEqual(a.weights, b.weights);
assert.notDeepEqual(a.weights, FSRS6.w);
near(a.personal.pred, b.personal.pred);
assert.ok(a.personal.loss < b.personal.loss);
near(FSRS6.withWeights(a.weights).initS(3), a.weights[2]);
assert.equal(compareSchedulers(history.slice(0, 387)).weights, null);
console.log('Scheduler equations, holdout evaluation and personalized fit passed');
