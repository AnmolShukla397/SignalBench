# SignalBench — hackathon draft

## Elevator pitch
Measure the misses.

## Inspiration
A binary-classifier evaluation notebook with development/holdout workflow guards. The goal is to make a real review problem in responsible ai and ml evaluation inspectable and repeatable.

## What it does
Import probabilities and explicit splits; tune a development threshold; inspect confusion cells and matching examples; save/freeze/reveal holdout; review groups, calibration, AUC, Brier and ECE; export threshold-tagged metrics and matching inputs.

The synthetic dataset has 56 development and 24 holdout predictions in two device groups. Threshold changes trade false positives against missed positives; this does not establish fairness or field usefulness.

## How it was built
React supplies the UI; Node and SQLite store account-owned work. UI/API/CLI share the validated domain engine. A loud orange poster, clickable 2×2 confusion matrix and flat evaluation notebook. Chivo is self-hosted under OFL. Sky/lime chapter fields and an ink-stamp hover affordance distinguish it from the dark desk and frosted thermograph.

## Technical challenge
Predict positive when probability is greater than or equal to the threshold. Zero-denominator ratios are unavailable. Balanced accuracy requires both classes. Rank AUC uses average ranks for ties and needs both labels. Brier is mean squared probability error. ECE uses ten equal-width bins weighted by support; probability 1 belongs to the last bin. The development sweep samples 21 thresholds at 0.05 increments. Majority-class share is a prevalence reference, not a separately trained baseline.

The server enforces save, freeze and reveal steps. Retuning or replacing input clears the freeze and holdout view. The UI falls back to development synchronously when leaving a revealed report, avoiding a stale-view crash. This is a workflow guard, not cryptographic blindness: input labels remain inspectable. Duplicate IDs across splits reject; semantic or near-duplicate leakage is not detected.

Groups are descriptive, not fairness certification. The n < 20 label is a reminder, not a confidence procedure. No model is trained or improved automatically. Limits: 2,000 rows, 20 groups, 400 KB CSV, development rows required. Current input JSON reflects an unsaved preview threshold so it matches the metric export; saving is separate.

## Verification and proposed impact
Thirteen engine cases cover confusion metrics, undefined ratios, calibration edges, AUC ties and 100 pairwise-oracle cases, holdout isolation, freeze/reveal/retune, quoted CSV, group totals and threshold-tagged export. Batch checks cover auth, ownership, CSRF, concurrency, real browser workflows, imports/exports, restart persistence, session expiry and responsive/motion fallbacks.

No field pilot has been conducted. Next evaluate target users' time, errors and review confidence on the same exercise, then validate against authorized real data. Scenario outputs are not measured social or operational impact.

## Attribution
OpenAI Codex assisted. Pre-existing account/server/build foundations were reused and disclosed. Retain PROVENANCE.md and third-party licenses. Verify the event permits AI and this reuse.

## Demo and publication
qa/demo.mp4 records the actual local product. Screenshots, complete source/build, examples and a two-minute narration outline are included. No repository or hosted-video URL is invented. Publish the app folder and use its real links when submitting. Prepared materials are not a registration or submitted entry.
