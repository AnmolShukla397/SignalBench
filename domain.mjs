import { string, demand } from "./server/core.mjs";
import { evaluate, sample } from "./lib/engine.mjs";
const run = (input, holdout = false) => {
  try {
    const report = evaluate(input, { holdout });
    return { input: report.config, report };
  } catch (e) {
    demand(false, e.message);
  }
};
export default {
  id: "signalbench",
  kind: "classifier-evaluation",
  validate(d) {
    return {
      title: string(d.title, "Evaluation title", 100),
      ...run(d.input),
      locked: null,
      revealed: false,
      note: "",
      requests: [],
    };
  },
  act(r, d) {
    const n = structuredClone(r);
    if (d.action === "calculate") {
      Object.assign(n, run(d.input));
      n.locked = null;
      n.revealed = false;
    } else if (d.action === "freeze") {
      demand(!r.locked, "This threshold is already frozen.");
      demand(r.report.holdoutRows > 0, "Add holdout rows before freezing.");
      n.locked = { threshold: r.input.threshold, at: new Date().toISOString() };
    } else if (d.action === "reveal") {
      demand(
        r.locked && r.locked.threshold === r.input.threshold,
        "Freeze the development threshold first.",
      );
      Object.assign(n, run(r.input, true));
      n.revealed = true;
    } else if (d.action === "note")
      n.note = string(d.note, "Evaluation note", 3000, false);
    else demand(false, "Unknown evaluation action.");
    return n;
  },
  columns: [
    { label: "Evaluation", value: (r) => r.title },
    { label: "Threshold", value: (r) => r.input.threshold },
    { label: "Dev N", value: (r) => r.report.development.metrics.n },
    { label: "Holdout revealed", value: (r) => r.revealed },
  ],
  samples() {
    return [
      {
        title: "Inspection classifier · synthetic predictions",
        ...run(sample()),
        locked: null,
        revealed: false,
        note: "Synthetic device groups. This workflow guard is not a cryptographically blind test.",
        requests: [],
      },
    ];
  },
};
