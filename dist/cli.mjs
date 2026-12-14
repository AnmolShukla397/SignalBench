#!/usr/bin/env node

// cli.mjs
import { readFile } from "node:fs/promises";

// lib/engine.mjs
var fail = (m) => {
  throw Error(m);
};
var ratio = (a, b) => b ? a / b : null;
function validate(input) {
  if (!input || !Array.isArray(input.rows) || !input.rows.length || input.rows.length > 2e3)
    fail("Use 1\u20132,000 prediction rows.");
  if (typeof input.threshold !== "number" || !Number.isFinite(input.threshold) || input.threshold < 0 || input.threshold > 1)
    fail("Threshold must be from 0 to 1.");
  const seen = /* @__PURE__ */ new Set();
  const rows = input.rows.map((r) => {
    if (!r || typeof r !== "object")
      fail(
        "Each prediction row must be an object with an ID, split, label, probability and group."
      );
    if (typeof r.id !== "string" || !/^[\w-]{1,80}$/.test(r.id) || seen.has(r.id))
      fail("IDs must be unique across development and holdout.");
    seen.add(r.id);
    if (!["dev", "test"].includes(r.split) || ![0, 1].includes(r.label) || typeof r.probability !== "number" || !Number.isFinite(r.probability) || r.probability < 0 || r.probability > 1)
      fail("Each row needs dev/test, label 0/1 and a probability from 0 to 1.");
    if (typeof r.group !== "string" || !r.group.trim() || r.group.trim().length > 80)
      fail("Each row needs a group label of 1\u201380 characters.");
    return {
      id: r.id,
      split: r.split,
      label: r.label,
      probability: r.probability,
      group: r.group.trim()
    };
  });
  if (!rows.some((r) => r.split === "dev"))
    fail("At least one development row is required.");
  if (new Set(rows.map((r) => r.group)).size > 20)
    fail("Use at most 20 groups.");
  return { threshold: input.threshold, rows };
}
function auc(rows) {
  const positive = rows.filter((r) => r.label === 1).length, negative = rows.length - positive;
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
  return (rankSum - positive * (positive + 1) / 2) / (positive * negative);
}
function metrics(rows, threshold) {
  let tp = 0, tn = 0, fp = 0, fn = 0;
  for (const r of rows) {
    const predicted = r.probability >= threshold;
    if (r.label === 1) {
      if (predicted) tp++;
      else fn++;
    } else if (predicted) fp++;
    else tn++;
  }
  const recall = ratio(tp, tp + fn), specificity = ratio(tn, tn + fp), precision = ratio(tp, tp + fp), bins = Array.from({ length: 10 }, (_, i) => ({
    low: i / 10,
    high: (i + 1) / 10,
    n: 0,
    predicted: 0,
    observed: 0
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
    observed: ratio(b.observed, b.n)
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
    balancedAccuracy: recall == null || specificity == null ? null : (recall + specificity) / 2,
    brier: ratio(
      rows.reduce((s, r) => s + (r.probability - r.label) ** 2, 0),
      rows.length
    ),
    ece: rows.length ? calibration.reduce(
      (s, b) => s + (b.n ? b.n / rows.length * Math.abs(b.predicted - b.observed) : 0),
      0
    ) : null,
    auc: auc(rows),
    majorityBaseline: rows.length ? Math.max(tp + fn, tn + fp) / rows.length : null,
    calibration
  };
}
function evaluate(input, { holdout = false } = {}) {
  const config = validate(input), dev = config.rows.filter((r) => r.split === "dev"), test = config.rows.filter((r) => r.split === "test");
  const section = (rows) => ({
    metrics: metrics(rows, config.threshold),
    groups: [...new Set(rows.map((r) => r.group))].sort().map((group) => ({
      group,
      ...metrics(
        rows.filter((r) => r.group === group),
        config.threshold
      )
    }))
  });
  return {
    config,
    development: section(dev),
    holdout: holdout ? section(test) : null,
    holdoutRows: test.length,
    sweep: Array.from({ length: 21 }, (_, i) => ({
      threshold: i / 20,
      ...metrics(dev, i / 20)
    })).map(({ calibration, ...rest }) => rest),
    method: "Positive when probability \u2265 threshold. Ten fixed calibration bins; probability 1 belongs to the last bin. Undefined ratios print as unavailable. Groups are descriptive, not a fairness certification. No model training or semantic duplicate detection."
  };
}
var cell = (v) => '"' + String(
  typeof v === "string" && /^\s*[=+@-]/.test(v) ? "'" + v : v ?? ""
).replaceAll('"', '""') + '"';
function csv(r) {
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
      "ECE"
    ]
  ];
  for (const [key, name] of [
    ["development", "dev"],
    ["holdout", "test"]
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
          m.ece
        ]);
    }
  return rows.map((r2) => r2.map(cell).join(",")).join("\r\n");
}

// cli.mjs
var [file, format = "json", mode = "dev"] = process.argv.slice(2);
if (!file || file === "--help") {
  console.log("Usage: node dist/cli.mjs input.json [json|csv] [dev|reveal]");
  process.exit(file ? 0 : 2);
}
try {
  if (!"json|csv".split("|").includes(format))
    throw Error("Unsupported output format.");
  if (!["dev", "reveal"].includes(mode)) throw Error("Choose dev or reveal.");
  const raw = await readFile(file, "utf8");
  if (new TextEncoder().encode(raw).length > 4e5)
    throw Error("Input file limit exceeded.");
  const parsed = JSON.parse(raw), input = parsed.input || parsed, report = evaluate(input, { holdout: mode === "reveal" });
  let output = JSON.stringify(report, null, 2) + "\n";
  if (format === "csv") output = csv(report);
  process.stdout.write(output);
} catch (e) {
  console.error("signalbench: " + e.message);
  process.exitCode = 1;
}
