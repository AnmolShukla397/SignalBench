import React, { useState, useMemo, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { Root, Field, Dialog, Empty, Footer, num } from "./Kit.jsx";
import { Brand, download } from "./UI.jsx";
import {
  AccountBar,
  DeleteDialog,
  NoteDialog,
  fileText,
  jsonDownload,
} from "./Common.jsx";
import { evaluate, sample, parseCSV, csv } from "../lib/engine.mjs";
import "./base.css";
import "./common.css";
import "./style.css";
const config = {
  id: "signalbench",
  name: "SignalBench",
  tagline: "Measure the misses.",
  saved: "Evaluation saved.",
  signupTitle: "Give your model an honest review.",
  loginTitle: "Back to the evidence.",
  source:
    "https://scikit-learn.org/stable/modules/classification_threshold.html",
  dataNote:
    "Binary prediction evaluation, not model training or a fairness certification. The holdout guard is a workflow convention, not cryptographic blindness: source rows remain inspectable. Retuning resets the freeze and holdout view. Duplicate IDs are rejected, but semantic or near-duplicate data leakage is not detected.",
};
const pct = (n) => (n == null ? "—" : (n * 100).toFixed(1) + "%"),
  decimal = (n) => (n == null ? "—" : n.toFixed(3)),
  labels = {
    tp: "True positive",
    fp: "False positive",
    fn: "False negative",
    tn: "True negative",
  };
function Matrix({ metrics: m, selected, onSelect }) {
  return (
    <div className="confusion-matrix" data-ui>
      <span className="matrix-axis">Actual class ↓ / predicted class →</span>
      <div className="matrix-predictions">
        <span>Positive</span>
        <span>Negative</span>
      </div>
      <div className="matrix-cells">
        {["tp", "fn", "fp", "tn"].map((key) => (
          <button
            key={key}
            className={"matrix-cell " + key}
            aria-pressed={selected === key}
            onClick={() => onSelect(key)}
            aria-label={labels[key] + ": " + m[key]}
          >
            <span>{labels[key]}</span>
            <strong>{m[key]}</strong>
            <small>
              {key === "tp" || key === "fn"
                ? "Actual positive"
                : "Actual negative"}
            </small>
          </button>
        ))}
      </div>
    </div>
  );
}
function Landing({ onDemo, onLogin, onSignup, busy }) {
  const [threshold, setThreshold] = useState(0.5),
    [selected, setSelected] = useState("fn"),
    r = evaluate({ ...sample(), threshold }),
    m = r.development.metrics;
  return (
    <>
      <header className="public-nav">
        <Brand config={config} />
        <nav>
          <a href="#bench-method">The protocol</a>
          <button onClick={onLogin}>Sign in</button>
          <button onClick={onSignup}>Create account</button>
        </nav>
      </header>
      <main id="main">
        <section className="signal-poster">
          <div className="hero-copy">
            <h1>
              Measure
              <br />
              the misses.
            </h1>
            <p>
              A binary-classifier workbench for the errors behind the headline
              score. Tune on development data, freeze the threshold, then review
              holdout evidence.
            </p>
            <button
              className="primary stamp-button"
              onClick={onDemo}
              disabled={busy}
            >
              Open the evaluation bench <span aria-hidden="true">↗</span>
            </button>
          </div>
          <div className="poster-matrix">
            <Matrix metrics={m} selected={selected} onSelect={setSelected} />
            <Field label="Example decision threshold">
              <input
                type="range"
                min="0"
                max="1"
                step=".05"
                value={threshold}
                onChange={(e) => setThreshold(Number(e.target.value))}
              />
            </Field>
            <div className="matrix-footnote" role="status">
              <span>Threshold {threshold.toFixed(2)}</span>
              <span>
                {labels[selected]}: {m[selected]}
              </span>
              <span>Dev F1 {pct(m.f1)}</span>
            </div>
            <p className="caption">
              Synthetic device predictions. Cells and metrics use the real
              evaluation engine.
            </p>
          </div>
        </section>
        <section id="bench-method" className="signal-method">
          <h2>
            Freeze first.
            <br />
            Then look.
          </h2>
          <div>
            <article>
              <h3>Development is where you tune.</h3>
              <p>
                Move the threshold and inspect precision, recall, missed
                positives and a development-only sweep.
              </p>
            </article>
            <article>
              <h3>Holdout is a separate step.</h3>
              <p>
                Freeze the saved threshold before revealing test metrics. Any
                retune clears the freeze and previous holdout view.
              </p>
            </article>
            <article>
              <h3>One score is never the whole record.</h3>
              <p>
                Review calibration, Brier score, AUC and per-group confusion
                counts. Undefined ratios remain unavailable, with no invented
                zeros.
              </p>
            </article>
          </div>
        </section>
        <section className="signal-closing">
          <h2>
            Keep the
            <br />
            full record.
          </h2>
          <div>
            <p>
              Bring prediction probabilities from your model. Keep the split,
              threshold and evaluation context with every export.
            </p>
            <button onClick={onSignup}>
              Create an evaluation <span aria-hidden="true">↗</span>
            </button>
            <p className="caption">
              No model training, paid API or cloud service required.
            </p>
          </div>
        </section>
      </main>
      <Footer config={config} />
    </>
  );
}
function Editor({ record, ws, onClose, onSaved }) {
  const start = record?.input || sample(),
    [title, setTitle] = useState(record?.title || "New classifier review"),
    [threshold, setThreshold] = useState(start.threshold),
    [raw, setRaw] = useState(
      [
        "id,split,label,probability,group",
        ...start.rows.map((r) =>
          [
            r.id,
            r.split,
            r.label,
            r.probability,
            '"' + r.group.replaceAll('"', '""') + '"',
          ].join(","),
        ),
      ].join("\n"),
    ),
    [error, setError] = useState("");
  return (
    <Dialog
      title={record ? "Replace prediction inputs" : "New classifier evaluation"}
      onClose={onClose}
      className="wide-dialog"
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            const input = { threshold: Number(threshold), rows: parseCSV(raw) };
            evaluate(input);
            const r = record
              ? await ws.act(record, "calculate", { input })
              : await ws.create({ title, input });
            if (r) {
              onSaved(r);
              onClose();
            }
          } catch (e) {
            setError(e.message);
          }
        }}
      >
        {!record && (
          <Field label="Evaluation title">
            <input
              required
              maxLength="100"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </Field>
        )}
        <Field label="Initial decision threshold">
          <input
            type="number"
            required
            min="0"
            max="1"
            step=".01"
            value={threshold}
            onChange={(e) => setThreshold(e.target.value)}
          />
        </Field>
        <div className="import-row">
          <Field label="Import predictions CSV">
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={async (e) => {
                try {
                  const text = await fileText(e.target.files[0], 400000);
                  parseCSV(text);
                  setRaw(text);
                  setError("");
                } catch (e) {
                  setError(e.message);
                }
                e.target.value = "";
              }}
            />
          </Field>
          <Field label="Import evaluation JSON">
            <input
              type="file"
              accept=".json,application/json"
              onChange={async (e) => {
                try {
                  const data = JSON.parse(
                      await fileText(e.target.files[0], 400000),
                    ),
                    r = evaluate(data.input || data).config;
                  setThreshold(r.threshold);
                  setRaw(
                    [
                      "id,split,label,probability,group",
                      ...r.rows.map((r) =>
                        [
                          r.id,
                          r.split,
                          r.label,
                          r.probability,
                          '"' + r.group.replaceAll('"', '""') + '"',
                        ].join(","),
                      ),
                    ].join("\n"),
                  );
                  setError("");
                } catch (e) {
                  setError(e.message);
                }
                e.target.value = "";
              }}
            />
          </Field>
        </div>
        <Field
          label="Prediction rows CSV"
          hint="id,split,label,probability,group. Splits dev/test; labels 0/1; probabilities 0–1. At most 2,000 rows and 20 groups. IDs must be unique across both splits."
        >
          <textarea
            className="code-input"
            rows="10"
            required
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
          />
        </Field>
        <p className="caption">
          Replacing inputs resets the threshold freeze and holdout view. Group
          results are descriptive; small groups cannot establish fairness or
          generalization.
        </p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="primary" disabled={ws.busy}>
            {ws.busy ? "Evaluating…" : "Save development evaluation"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
function Sweep({ rows, threshold }) {
  const host = useRef(null),
    [width, setWidth] = useState(600);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.max(240, entry.contentRect.width)),
    );
    observer.observe(host.current);
    return () => observer.disconnect();
  }, []);
  const height = 140,
    x = (t) => 28 + t * (width - 50),
    y = (v) => 115 - (v ?? 0) * 90;
  return (
    <svg
      ref={host}
      className="threshold-sweep"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Development F1 by threshold. This sweep never uses holdout rows."
    >
      {[0, 0.5, 1].map((v) => (
        <g key={v}>
          <line x1="28" x2={width - 22} y1={y(v)} y2={y(v)} stroke="#e0dfd8" />
          <text x="20" y={y(v) + 4} textAnchor="end">
            {v}
          </text>
        </g>
      ))}
      <path
        d={rows
          .filter((r) => r.f1 != null)
          .map((r, i) => (i ? "L" : "M") + x(r.threshold) + "," + y(r.f1))
          .join(" ")}
        fill="none"
        stroke="#1a1a17"
        strokeWidth="2"
      />
      <line
        x1={x(threshold)}
        x2={x(threshold)}
        y1="20"
        y2="115"
        stroke="#a35a19"
        strokeDasharray="4 3"
      />
      <text x="28" y="136">
        0
      </text>
      <text x={width - 22} y="136" textAnchor="end">
        1 / threshold
      </text>
    </svg>
  );
}
function Workspace({ ws }) {
  const [id, setId] = useState(null),
    [modal, setModal] = useState(null),
    [view, setView] = useState("dev"),
    [selected, setSelected] = useState("fn"),
    [draft, setDraft] = useState(0.5),
    [all, setAll] = useState(false),
    record = ws.records.find((r) => r.id === id) || ws.records[0];
  useEffect(() => {
    if (record) {
      setDraft(record.input.threshold);
      if (!record.revealed) setView("dev");
    }
  }, [record?.id, record?.version]);
  const preview = useMemo(
      () => (record ? evaluate({ ...record.input, threshold: draft }) : null),
      [record?.id, record?.version, draft],
    ),
    activeView =
      view === "test" && record?.revealed && record?.report.holdout
        ? "test"
        : "dev",
    section =
      activeView === "test" ? record?.report.holdout : preview?.development,
    m = section?.metrics;
  const predictions =
    record?.input.rows.filter(
      (r) =>
        r.split === activeView &&
        (r.label === 1
          ? r.probability >= draft
            ? "tp"
            : "fn"
          : r.probability >= draft
            ? "fp"
            : "tn") === selected,
    ) || [];
  return (
    <>
      <AccountBar config={config} ws={ws}>
        <span>Model review notebook</span>
        {record && (
          <select
            aria-label="Saved evaluations"
            value={record.id}
            onChange={(e) => {
              setId(e.target.value);
              setView("dev");
            }}
          >
            {ws.records.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title}
              </option>
            ))}
          </select>
        )}
      </AccountBar>
      <main id="main" className="workspace bench-work">
        <div className="work-title">
          <div>
            <h1>{record?.title || "Classifier evaluations"}</h1>
            <p>
              {record
                ? `${record.report.development.metrics.n} development rows · ${record.report.holdoutRows} holdout rows · positive when probability ≥ threshold`
                : "Import predictions with explicit development and holdout splits."}
            </p>
          </div>
          <div className="actions">
            {record && (
              <button onClick={() => setModal("edit")}>Replace inputs</button>
            )}
            <button className="primary" onClick={() => setModal("new")}>
              New evaluation
            </button>
          </div>
        </div>
        {!record ? (
          <Empty
            title="Start with probabilities, not a headline score."
            label="Create an evaluation"
            onAction={() => setModal("new")}
          >
            Import your model’s binary predictions. Tune the development
            threshold before revealing holdout metrics.
          </Empty>
        ) : (
          <>
            <div className="evaluation-protocol">
              <div
                className="evaluation-tabs"
                role="group"
                aria-label="Evaluation split"
              >
                <button
                  aria-pressed={activeView === "dev"}
                  onClick={() => setView("dev")}
                >
                  Development
                </button>
                <button
                  aria-pressed={activeView === "test"}
                  disabled={!record.revealed}
                  onClick={() => setView("test")}
                >
                  Holdout {record.revealed ? "" : "/ not revealed"}
                </button>
              </div>
              <span>
                {record.locked
                  ? "Frozen at " + record.locked.threshold.toFixed(2)
                  : "Tuning / holdout hidden"}
              </span>
              <div className="actions">
                {!record.locked ? (
                  <button
                    disabled={
                      ws.busy ||
                      draft !== record.input.threshold ||
                      !record.report.holdoutRows
                    }
                    onClick={() => ws.act(record, "freeze")}
                  >
                    Freeze threshold
                  </button>
                ) : !record.revealed ? (
                  <button
                    className="primary"
                    disabled={ws.busy}
                    onClick={async () => {
                      if (await ws.act(record, "reveal")) setView("test");
                    }}
                  >
                    Reveal holdout
                  </button>
                ) : (
                  <button
                    disabled={ws.busy}
                    onClick={() =>
                      ws.act(record, "calculate", { input: record.input })
                    }
                  >
                    Unlock and retune
                  </button>
                )}
              </div>
            </div>
            <div className="bench-main">
              <section className="matrix-paper">
                <div className="panel-title">
                  <h2>
                    {activeView === "dev" ? "Development" : "Holdout"} confusion
                  </h2>
                  <span>{m.n} rows</span>
                </div>
                <Matrix
                  metrics={m}
                  selected={selected}
                  onSelect={setSelected}
                />
                <div className="classification-metrics">
                  {[
                    ["Precision", pct(m.precision)],
                    ["Recall", pct(m.recall)],
                    ["F1", pct(m.f1)],
                    ["Balanced accuracy", pct(m.balancedAccuracy)],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <span>{k}</span>
                      <strong>{v}</strong>
                    </div>
                  ))}
                </div>
                <p className="caption">
                  A dash means the denominator is zero or a required class is
                  absent. It does not mean zero performance.
                </p>
              </section>
              <section className="threshold-paper">
                <div className="panel-title">
                  <h2>Development threshold</h2>
                  <strong>{draft.toFixed(2)}</strong>
                </div>
                <Field label="Decision threshold">
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step=".01"
                    disabled={!!record.locked || ws.busy}
                    value={draft}
                    onChange={(e) => setDraft(Number(e.target.value))}
                  />
                </Field>
                <div className="threshold-save">
                  <p>
                    {record.locked
                      ? "Frozen. Unlock to retune; doing so hides holdout results."
                      : draft === record.input.threshold
                        ? "Saved development threshold."
                        : "Unsaved development preview."}
                  </p>
                  <button
                    disabled={
                      ws.busy ||
                      !!record.locked ||
                      draft === record.input.threshold
                    }
                    onClick={() =>
                      ws.act(record, "calculate", {
                        input: { ...record.input, threshold: draft },
                      })
                    }
                  >
                    Save threshold
                  </button>
                </div>
                <Sweep rows={preview.sweep} threshold={draft} />
                <p className="caption">
                  F1 sweep uses development rows only. A frozen threshold is a
                  workflow guard, not a blind-data security boundary.
                </p>
                <dl className="model-quality">
                  {[
                    ["AUC", decimal(m.auc)],
                    ["Brier score", decimal(m.brier)],
                    ["ECE / 10 fixed bins", decimal(m.ece)],
                    ["Majority-class share", pct(m.majorityBaseline)],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            </div>
            <div className="bench-details">
              <section className="group-review">
                <div className="panel-title">
                  <h2>Group breakdown</h2>
                  <span>
                    {activeView === "dev" ? "Development" : "Holdout"} only
                  </span>
                </div>
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Group</th>
                        {["N", "FP", "FN", "Precision", "Recall", "F1"].map(
                          (k) => (
                            <th className="number" key={k}>
                              {k}
                            </th>
                          ),
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {section.groups.map((g) => (
                        <tr key={g.group}>
                          <td>
                            {g.group}
                            {g.n < 20 && <small>Small group / n &lt; 20</small>}
                          </td>
                          {[
                            g.n,
                            g.fp,
                            g.fn,
                            pct(g.precision),
                            pct(g.recall),
                            pct(g.f1),
                          ].map((v, i) => (
                            <td className="number" key={i}>
                              {v}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="caption">
                  Differences are descriptive. Sample size, confidence and
                  application context still need review.
                </p>
              </section>
              <section className="miss-review">
                <h2>{labels[selected]} rows</h2>
                <p className="caption">
                  Select a matrix cell to inspect matching examples.
                </p>
                {!predictions.length ? (
                  <p className="no-matches">
                    No matching rows at this threshold.
                  </p>
                ) : (
                  <div className="prediction-list">
                    {predictions.slice(0, all ? 2000 : 5).map((r) => (
                      <div key={r.id}>
                        <code>{r.id}</code>
                        <span>{r.group}</span>
                        <strong>{r.probability.toFixed(3)}</strong>
                      </div>
                    ))}
                  </div>
                )}
                {predictions.length > 5 && (
                  <button className="text-action" onClick={() => setAll(!all)}>
                    {all
                      ? "Show first five"
                      : "Show all " + predictions.length + " matching rows"}
                  </button>
                )}
              </section>
            </div>
            <section className="calibration-section">
              <div>
                <h2>Calibration bins</h2>
                <p className="caption">
                  Mean prediction versus observed positive rate. Empty bins
                  remain empty. ECE weights each bin by its share of rows.
                </p>
              </div>
              <div className="calibration-bins">
                {m.calibration.map((b, i) => (
                  <div key={i}>
                    <span>
                      {b.low.toFixed(1)}–{b.high.toFixed(1)}
                    </span>
                    <div className="bin-bars">
                      <i style={{ height: (b.predicted ?? 0) * 70 + "px" }} />
                      <b style={{ height: (b.observed ?? 0) * 70 + "px" }} />
                    </div>
                    <small>{b.n ? b.n + " rows" : "Empty"}</small>
                  </div>
                ))}
              </div>
              <p className="caption calibration-key">
                Ink bar: mean prediction. Orange bar: observed positive
                fraction.
              </p>
            </section>
            <div className="evaluation-tools">
              <p className="caption">{record.note || record.report.method}</p>
              <div className="actions">
                <button
                  onClick={() =>
                    download(
                      csv(activeView === "test" ? record.report : preview),
                      "signalbench-metrics.csv",
                      "text/csv",
                    )
                  }
                >
                  Metrics CSV
                </button>
                <button
                  onClick={() =>
                    jsonDownload(
                      {
                        title: record.title,
                        input:
                          activeView === "dev"
                            ? { ...record.input, threshold: draft }
                            : record.input,
                      },
                      "signalbench-input.json",
                    )
                  }
                >
                  Input JSON
                </button>
                <button onClick={() => setModal("note")}>Review note</button>
                <button
                  className="text-action danger"
                  onClick={() => setModal("delete")}
                >
                  Delete
                </button>
              </div>
            </div>
          </>
        )}
      </main>
      {(modal === "new" || modal === "edit") && (
        <Editor
          record={modal === "edit" ? record : null}
          key={modal + record?.id}
          ws={ws}
          onClose={() => setModal(null)}
          onSaved={(r) => {
            setId(r.id);
            setView("dev");
          }}
        />
      )}
      {modal === "note" && (
        <NoteDialog record={record} ws={ws} onClose={() => setModal(null)} />
      )}{" "}
      {modal === "delete" && (
        <DeleteDialog record={record} ws={ws} onClose={() => setModal(null)} />
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(
  <Root config={config} landing={Landing}>
    {(ws) => <Workspace ws={ws} />}
  </Root>,
);
