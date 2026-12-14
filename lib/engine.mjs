const fail = (m) => {
  throw Error(m);
};
const ratio = (a, b) => (b ? a / b : null);
export function validate(input) {
  if (
    !input ||
    !Array.isArray(input.rows) ||
    !input.rows.length ||
    input.rows.length > 2000
  )
    fail("Use 1–2,000 prediction rows.");
  if (
    typeof input.threshold !== "number" ||
    !Number.isFinite(input.threshold) ||
    input.threshold < 0 ||
    input.threshold > 1
  )
    fail("Threshold must be from 0 to 1.");
  const seen = new Set();
  const rows = input.rows.map((r) => {
    if (!r || typeof r !== "object")
      fail(
        "Each prediction row must be an object with an ID, split, label, probability and group.",
      );
    if (
      typeof r.id !== "string" ||
      !/^[\w-]{1,80}$/.test(r.id) ||
      seen.has(r.id)
    )
      fail("IDs must be unique across development and holdout.");
    seen.add(r.id);
    if (
      !["dev", "test"].includes(r.split) ||
      ![0, 1].includes(r.label) ||
      typeof r.probability !== "number" ||
      !Number.isFinite(r.probability) ||
      r.probability < 0 ||
      r.probability > 1
    )
      fail("Each row needs dev/test, label 0/1 and a probability from 0 to 1.");
    if (
      typeof r.group !== "string" ||
      !r.group.trim() ||
      r.group.trim().length > 80
    )
      fail("Each row needs a group label of 1–80 characters.");
    return {
      id: r.id,
      split: r.split,
      label: r.label,
      probability: r.probability,
      group: r.group.trim(),
    };
  });
  if (!rows.some((r) => r.split === "dev"))
    fail("At least one development row is required.");
  if (new Set(rows.map((r) => r.group)).size > 20)
    fail("Use at most 20 groups.");
  return { threshold: input.threshold, rows };
}
export function auc(rows) {
  const positive = rows.filter((r) => r.label === 1).length,
    negative = rows.length - positive;
  if (!positive || !negative) return null;
  const sorted = [...rows].sort((a, b) => a.probability - b.probability);
  let rankSum = 0;
  for (let i = 0; i < sorted.length; ) {
    let j = i + 1;
    while (j < sorted.length && sorted[j].probability === sorted[i].probability)
      j++;
    const rank = (i + 1 + j) / 2;
    rankSum += sorted.slice(i, j).filter((r) => r.label === 1).length * rank;
    i = j;
  }
  return (rankSum - (positive * (positive + 1)) / 2) / (positive * negative);
}
export function metrics(rows, threshold) {
  let tp = 0,
    tn = 0,
    fp = 0,
    fn = 0;
  for (const r of rows) {
    const predicted = r.probability >= threshold;
    if (r.label === 1) {
      if (predicted) tp++;
      else fn++;
    } else if (predicted) fp++;
    else tn++;
  }
  const recall = ratio(tp, tp + fn),
    specificity = ratio(tn, tn + fp),
    precision = ratio(tp, tp + fp),
    bins = Array.from({ length: 10 }, (_, i) => ({
      low: i / 10,
      high: (i + 1) / 10,
      n: 0,
      predicted: 0,
      observed: 0,
    }));
  for (const r of rows) {
    const b = bins[Math.min(9, Math.floor(r.probability * 10))];
    b.n++;
    b.predicted += r.probability;
    b.observed += r.label;
  }
  const calibration = bins.map((b) => ({
    ...b,
    predicted: ratio(b.predicted, b.n),
    observed: ratio(b.observed, b.n),
  }));
  return {
    n: rows.length,
    tp,
    tn,
    fp,
    fn,
    positives: tp + fn,
    negatives: tn + fp,
    accuracy: ratio(tp + tn, rows.length),
    precision,
    recall,
    specificity,
    f1: ratio(2 * tp, 2 * tp + fp + fn),
    balancedAccuracy:
      recall == null || specificity == null ? null : (recall + specificity) / 2,
    brier: ratio(
      rows.reduce((s, r) => s + (r.probability - r.label) ** 2, 0),
      rows.length,
    ),
    ece: rows.length
      ? calibration.reduce(
          (s, b) =>
            s +
            (b.n
              ? (b.n / rows.length) * Math.abs(b.predicted - b.observed)
              : 0),
          0,
        )
      : null,
    auc: auc(rows),
    majorityBaseline: rows.length
      ? Math.max(tp + fn, tn + fp) / rows.length
      : null,
    calibration,
  };
}
export function evaluate(input, { holdout = false } = {}) {
  const config = validate(input),
    dev = config.rows.filter((r) => r.split === "dev"),
    test = config.rows.filter((r) => r.split === "test");
  const section = (rows) => ({
    metrics: metrics(rows, config.threshold),
    groups: [...new Set(rows.map((r) => r.group))].sort().map((group) => ({
      group,
      ...metrics(
        rows.filter((r) => r.group === group),
        config.threshold,
      ),
    })),
  });
  return {
    config,
    development: section(dev),
    holdout: holdout ? section(test) : null,
    holdoutRows: test.length,
    sweep: Array.from({ length: 21 }, (_, i) => ({
      threshold: i / 20,
      ...metrics(dev, i / 20),
    })).map(({ calibration, ...rest }) => rest),
    method:
      "Positive when probability ≥ threshold. Ten fixed calibration bins; probability 1 belongs to the last bin. Undefined ratios print as unavailable. Groups are descriptive, not a fairness certification. No model training or semantic duplicate detection.",
  };
}
export function parseCSV(raw) {
  if (typeof raw !== "string" || raw.length > 400000)
    fail("CSV limit: 400 KB.");
  const rows = [];
  let row = [],
    cell = "",
    quoted = false,
    afterQuote = false;
  const s = raw.replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') {
        quoted = false;
        afterQuote = true;
      } else cell += c;
    } else if (c === '"') {
      if (cell || afterQuote) fail("Unexpected quote in CSV.");
      quoted = true;
    } else if (c === "," || c === "\n" || c === "\r") {
      row.push(cell);
      cell = "";
      afterQuote = false;
      if (c !== ",") {
        if (c === "\r" && s[i + 1] === "\n") i++;
        rows.push(row);
        row = [];
      }
    } else {
      if (afterQuote)
        fail("Characters after a closing quote are not supported.");
      cell += c;
    }
    if (rows.length > 2002) fail("CSV row limit exceeded.");
  }
  if (quoted) fail("Unclosed CSV quote.");
  if (cell || row.length || afterQuote) {
    row.push(cell);
    rows.push(row);
  }
  if (rows[0]?.join(",") !== "id,split,label,probability,group")
    fail("CSV header must be id,split,label,probability,group.");
  return rows.slice(1).map((r, i) => {
    if (
      r.length !== 5 ||
      !/^([01])$/.test(r[2]) ||
      !/^(?:0(?:\.\d+)?|1(?:\.0+)?)$/.test(r[3])
    )
      fail(`CSV row ${i + 2}: invalid label or probability.`);
    return {
      id: r[0],
      split: r[1],
      label: Number(r[2]),
      probability: Number(r[3]),
      group: r[4],
    };
  });
}
const cell = (v) =>
  '"' +
  String(
    typeof v === "string" && /^\s*[=+@-]/.test(v) ? "'" + v : (v ?? ""),
  ).replaceAll('"', '""') +
  '"';
export function csv(r) {
  const rows = [
    [
      "Split",
      "Group",
      "Threshold",
      "N",
      "TP",
      "FP",
      "TN",
      "FN",
      "Accuracy",
      "Precision",
      "Recall",
      "F1",
      "AUC",
      "Brier",
      "ECE",
    ],
  ];
  for (const [key, name] of [
    ["development", "dev"],
    ["holdout", "test"],
  ])
    if (r[key]) {
      for (const m of [{ group: "All", ...r[key].metrics }, ...r[key].groups])
        rows.push([
          name,
          m.group,
          r.config.threshold,
          m.n,
          m.tp,
          m.fp,
          m.tn,
          m.fn,
          m.accuracy,
          m.precision,
          m.recall,
          m.f1,
          m.auc,
          m.brier,
          m.ece,
        ]);
    }
  return rows.map((r) => r.map(cell).join(",")).join("\r\n");
}
export function sample() {
  return {
    threshold: 0.5,
    rows: Array.from({ length: 80 }, (_, i) => {
      const label = i % 5 === 0 || i % 7 === 0 ? 1 : 0,
        noise = ((i * 19) % 31) / 100;
      return {
        id: "sample-" + (i + 1),
        split: i < 56 ? "dev" : "test",
        label,
        probability: Math.min(
          1,
          Math.max(
            0,
            label ? 0.4 + noise : 0.1 + noise + (i % 9 === 0 ? 0.3 : 0),
          ),
        ),
        group: i % 2 ? "Device B" : "Device A",
      };
    }),
  };
}
