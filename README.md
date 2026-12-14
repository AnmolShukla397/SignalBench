# SignalBench

Measure the misses.

**Field:** Responsible AI and ML evaluation. A binary-classifier evaluation notebook with development/holdout workflow guards.

![Working interface](qa/workspace-1440.png)

## Run the included build

Install **Node.js 24+**, then from this folder:

~~~sh
node server/dev.mjs
~~~

Open [http://localhost:9903](http://localhost:9903). No npm installation, API key, Python environment or paid service is needed for the included build. Open the isolated example or create an account. New accounts start empty. Accounts and work persist in .data/workspace.sqlite3; retain that directory. Example accounts cannot be recovered after sign-out.

## Develop from source

~~~sh
npm ci
npm test
npm run build
npm start
~~~

Rebuild after edits; the local adapter reloads the built server module. Ctrl+C stops it. PORT selects another loopback port; APP_DB selects a SQLite file for local operations.

## Working features

Import probabilities and explicit splits; tune a development threshold; inspect confusion cells and matching examples; save/freeze/reveal holdout; review groups, calibration, AUC, Brier and ECE; export threshold-tagged metrics and matching inputs.

Persistent email/password accounts, profile editing, sign-out inside the profile, owner checks, CSRF rejection, version-conflict handling and idempotent mutations are included. Forms have validation, loading and error feedback; new accounts have real empty states.

## Method and boundaries

Predict positive when probability is greater than or equal to the threshold. Zero-denominator ratios are unavailable. Balanced accuracy requires both classes. Rank AUC uses average ranks for ties and needs both labels. Brier is mean squared probability error. ECE uses ten equal-width bins weighted by support; probability 1 belongs to the last bin. The development sweep samples 21 thresholds at 0.05 increments. Majority-class share is a prevalence reference, not a separately trained baseline.

The server enforces save, freeze and reveal steps. Retuning or replacing input clears the freeze and holdout view. The UI falls back to development synchronously when leaving a revealed report, avoiding a stale-view crash. This is a workflow guard, not cryptographic blindness: input labels remain inspectable. Duplicate IDs across splits reject; semantic or near-duplicate leakage is not detected.

Groups are descriptive, not fairness certification. The n < 20 label is a reminder, not a confidence procedure. No model is trained or improved automatically. Limits: 2,000 rows, 20 groups, 400 KB CSV, development rows required. Current input JSON reflects an unsaved preview threshold so it matches the metric export; saving is separate.

## Standalone CLI

The bundled CLI requires no installed packages:

~~~sh
node dist/cli.mjs examples/input.json
node dist/cli.mjs examples/input.json csv > development.csv
node dist/cli.mjs examples/input.json csv reveal > all-metrics.csv
~~~

Input is a plain configuration or exported input envelope. VeilKit also accepts plain HAR or input.har. Output is stdout; errors are stderr. Exit codes: 0 success/help, 1 invalid input/file/format, 2 missing input. Use node dist/cli.mjs --help for syntax.

## Stack and structure

React 19, native CSS, esbuild, Node HTTP/Web Crypto and SQLite. No 3D dependency is required for this interface.

- lib/engine.mjs: validated deterministic engine and exports.
- domain.mjs: server-calculated records and allowed actions.
- web/: product UI and reused auth/form/dialog foundations.
- server/: local adapter, schema, session/CSRF and ownership logic.
- scripts/build.mjs: browser assets, embedded API and standalone CLI.
- tests/engine.test.mjs: Thirteen engine cases cover confusion metrics, undefined ratios, calibration edges, AUC ties and 100 pairwise-oracle cases, holdout isolation, freeze/reveal/retune, quoted CSV, group totals and threshold-tagged export.
- examples/: synthetic fixtures for UI, CLI and tests.
- dist/: complete prebuilt distribution.
- qa/: screenshots, recorded demo and inspection evidence.

## Evidence and references

The synthetic dataset has 56 development and 24 holdout predictions in two device groups. Threshold changes trade false positives against missed positives; this does not establish fairness or field usefulness.

[scikit-learn threshold guidance](https://scikit-learn.org/stable/modules/classification_threshold.html) and [metric definitions](https://scikit-learn.org/stable/modules/model_evaluation.html). The bounded JavaScript implementation is original; scikit-learn is not a runtime dependency.

Read SECURITY.md, PROVENANCE.md, DESIGN.md, QA.md and SUBMISSION.md. This is a complete local prototype, not a managed public service. Code is MIT; fonts/libraries retain their notices. No hosted service or submitted hackathon entry is claimed.

## Repository

[GitHub source](https://github.com/AnmolShukla397/SignalBench). Source, reproducible examples, tests and a runnable prebuilt distribution are included.
