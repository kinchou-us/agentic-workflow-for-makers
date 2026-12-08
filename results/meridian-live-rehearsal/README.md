# Meridian live rehearsal evidence

Meridian is a simulated customer. These are selected artifacts from two rehearsals covering three live OpenAI runs with `gpt-5.4-mini` and IntentGate v1.3. PR #40 supplied the standalone confirmation example. The PR #36 PM run and the PR #39 builder run form one end-to-end handoff.

| What to open | What it demonstrates |
|---|---|
| [Confirmation request](confirmation/confirmation-request.md) and its [draft intent package](confirmation/customer-intent-package.md) | PR #40 verified that the PM bot shows Pending and produces no handoff before a customer decision. After an operator-assisted retry of a malformed panel answer, the run passed the gate and parked at confirmation. |
| [Approved intent package](handoff/customer-intent-package.md) and [gate report](handoff/gate-report.md) | The two files handed to the builder in the successful rehearsal. The operator explicitly approved the simulated scope in this package, which omits the Friday board-pack requirement. |
| [Build report](build-report.md) and [backfill verification](backfill-verification.json) | The builder verified the repair in two rounds. Coverage moved from 47 deals at 2.90× to 88 of 88 at 3.40×. |

The approved intent package is preserved as generated. Its draft confirmation section contains the model-written approval text later addressed in PR #40. The gate report records the outcome of the explicit operator decision. Its `vv1` package label matches the original generated report and refers to package v1. Use the separate PR #40 request above to show the corrected Pending display.

Confirmation verification · Live PM verification · Live builder verification
