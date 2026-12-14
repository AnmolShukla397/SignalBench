# Local verification — 30 November 2026

The batch has 35 passing engine cases: VeilKit 11, ColdSpan 11 and SignalBench 13. These include 100 varied temperature traces and 100 AUC comparisons against a pairwise oracle.

Fifteen API groups check authentication, invalid input, ownership, CSRF rejection, idempotent replay, concurrent edits, exports and saved re-login. VeilKit additionally checks that synthetic secrets do not enter stored/exported records. SignalBench checks freeze/reveal/retune enforcement.

Three real Chrome journeys cover public interactions, sample edits, downloads, profile, signup, file imports, saved records, reload and re-login. VeilKit’s browser test inspects the outgoing save request for synthetic canaries. SignalBench’s unlock transition is a regression check. The 1440/768/390 captures show no page-wide overflow.

Motion checks cover stationary hover targets, native cursors and visible focus in all three apps. ColdSpan verifies live ribbon movement, offscreen pause, static reduced motion and working calculations without WebGL.

Clean npm ci/test/build runs passed from empty directories with registry lockfiles. All three bundled CLIs and prebuilt APIs ran without installed dependencies. Restart persistence, expired-session re-login and graceful shutdown passed. MP4 recordings show the actual local apps; ffprobe verified playable duration/codec.

Public design inspections have no FAIL findings with an explicit few-pictures exception. Actual working product output replaces unrelated photography. Raw findings and capped internal critiques remain in qa. Browser scope is local Chrome/macOS, not every device. No external security audit or field pilot is claimed.
