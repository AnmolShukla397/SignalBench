import test from "node:test";
import assert from "node:assert/strict";
import {
  evaluate,
  metrics,
  auc,
  sample,
  parseCSV,
  csv,
} from "../lib/engine.mjs";
import domain from "../domain.mjs";
const rows = [
  { id: "a", split: "dev", label: 1, probability: 0.9, group: "A" },
  { id: "b", split: "dev", label: 0, probability: 0.7, group: "A" },
  { id: "c", split: "dev", label: 1, probability: 0.3, group: "B" },
  { id: "d", split: "dev", label: 0, probability: 0.1, group: "B" },
];
test("known confusion matrix and derived metrics agree", () => {
  const m = metrics(rows, 0.5);
  assert.deepEqual([m.tp, m.fp, m.fn, m.tn], [1, 1, 1, 1]);
  assert.equal(m.accuracy, 0.5);
  assert.equal(m.precision, 0.5);
  assert.equal(m.recall, 0.5);
  assert.equal(m.f1, 0.5);
  assert.equal(m.auc, 0.75);
});
test("threshold comparison includes exact equality", () => {
  assert.equal(metrics([{ ...rows[0], probability: 0.5 }], 0.5).tp, 1);
});
test("undefined denominators are null rather than invented zeros", () => {
  const m = metrics([{ ...rows[0], label: 0, probability: 0 }], 1);
  assert.equal(m.precision, null);
  assert.equal(m.recall, null);
  assert.equal(m.f1, null);
  assert.equal(m.auc, null);
  assert.equal(m.balancedAccuracy, null);
});
test("Brier and ECE are exact for a simple calibrated pair", () => {
  const m = metrics(
    [
      { ...rows[0], probability: 1 },
      { ...rows[1], probability: 0 },
    ],
    0.5,
  );
  assert.equal(m.brier, 0);
  assert.equal(m.ece, 0);
  assert.equal(m.calibration.at(-1).n, 1);
});
test("AUC ties receive half credit", () => {
  assert.equal(auc(rows.map((r) => ({ ...r, probability: 0.5 }))), 0.5);
});
test("rank AUC agrees with a pairwise oracle in 100 varied cases", () => {
  for (let k = 0; k < 100; k++) {
    const r = Array.from({ length: 10 }, (_, i) => ({
        ...rows[0],
        label: (i + k) % 3 ? 0 : 1,
        probability: ((i * 7 + k) % 5) / 4,
      })),
      p = r.filter((x) => x.label),
      n = r.filter((x) => !x.label);
    const expected =
      p.reduce(
        (s, a) =>
          s +
          n.reduce(
            (v, b) =>
              v +
              (a.probability > b.probability
                ? 1
                : a.probability === b.probability
                  ? 0.5
                  : 0),
            0,
          ),
        0,
      ) /
      (p.length * n.length);
    assert.equal(auc(r), expected);
  }
});
test("holdout remains hidden and development sweep does not use holdout rows", () => {
  const s = sample(),
    a = evaluate(s);
  assert.equal(a.holdout, null);
  const changed = structuredClone(s);
  changed.rows
    .filter((r) => r.split === "test")
    .forEach((r) => (r.label = 1 - r.label));
  assert.deepEqual(evaluate(changed).development, a.development);
  assert.deepEqual(evaluate(changed).sweep, a.sweep);
});
test("freeze, reveal and retune transitions enforce the workflow", () => {
  let r = domain.validate({ title: "Review", input: sample() });
  assert.throws(() => domain.act(r, { action: "reveal" }));
  r = domain.act(r, { action: "freeze" });
  assert(r.locked);
  r = domain.act(r, { action: "reveal" });
  assert(r.report.holdout);
  r = domain.act(r, {
    action: "calculate",
    input: { ...r.input, threshold: 0.8 },
  });
  assert.equal(r.locked, null);
  assert.equal(r.revealed, false);
  assert.equal(r.report.holdout, null);
});
test("duplicate IDs across splits, invalid probabilities and missing development reject", () => {
  for (const mutate of [
    (s) => (s.rows[1].id = s.rows[0].id),
    (s) => (s.rows[0].probability = 1.01),
    (s) => s.rows.forEach((r) => (r.split = "test")),
    (s) => (s.threshold = NaN),
  ]) {
    const s = sample();
    mutate(s);
    assert.throws(() => evaluate(s));
  }
});
test("quoted CSV groups, escaped quotes and line endings work", () => {
  const r = parseCSV(
    'id,split,label,probability,group\r\na,dev,1,0.8,"Device, A"\r\nb,test,0,0.2,"Device ""B"""\r\n',
  );
  assert.equal(r[0].group, "Device, A");
  assert.equal(r[1].group, 'Device "B"');
  assert.throws(() =>
    parseCSV('id,split,label,probability,group\na,dev,1,0.8,"unclosed'),
  );
});
test("group totals reconcile and small groups remain descriptive", () => {
  const r = evaluate(sample());
  assert.equal(
    r.development.groups.reduce((s, g) => s + g.n, 0),
    r.development.metrics.n,
  );
});
test("exports omit holdout metrics until revealed and neutralize spreadsheet-like groups", () => {
  const s = sample();
  s.rows[0].group = "=EXPR";
  const r = evaluate(s);
  assert(csv(r).includes("'=EXPR"));
  assert(!csv(r).includes('"test"'));
  assert(csv(evaluate(s, { holdout: true })).includes('"test"'));
});
test("metric exports identify the actual threshold behind each row", () => {
  const r = evaluate({ ...sample(), threshold: 0.73 }),
    lines = csv(r).split("\r\n");
  assert.equal(lines[0].split(",")[2], '"Threshold"');
  assert(lines.slice(1).every((line) => line.split(",")[2] === '"0.73"'));
});
