# Test plan — the runs that prove the system works

## Purpose

This plan lists the runs that prove the system works end to end — not just the happy path, but the ways a run can go back, get declined, or stop. Each case is a scenario with an expected outcome. When the IntentGate Standard changes (a new version), or the runner or prompts change in a way that affects decisions, re-run the full set and confirm every case still behaves as expected. A Standard change never re-scores an old run; it produces new runs under the new version, and the old runs stay as history.

## How to read a case

- **Scenario:** what the requester asks for, and what happens in the run.
- **What it tests:** the rule or mechanism the case exercises.
- **Expected outcome:** what a correct run does. If the run does something else, that is a defect, not a different result.
- **Status:** which run covers it, or whether it is untested.

## The cases

### T-01 — Happy path, full cycle (PM + builder, full commitment)

- **Scenario:** A request that triggers the full gate (company-wide number, a definition change, leadership sees it). The PM agent collects evidence, drafts the package, the pre-gate matches, the panel scores a pass, the Challenger's objections are answered, the customer confirms, and the builder assesses, negotiates, reproduces the failure, patches it, verifies the backfill, and reports. Full commitment.
- **What it tests:** the whole system, end to end, under the current Standard version.
- **Expected outcome:** Verdict PASS; customer confirms; builder assessment converges; reproduction shows the "before" number; patch lands; backfill verified; build report filed.
- **Status:** Covered. Run-003 (PASS 20 of 20, builder complete, fix merged) and run-005 (PASS 20 of 20 under Standard v1.3, builder complete).

### T-02 — Fast lane, happy path

- **Scenario:** A low-risk, one-off request with no full-gate trigger (a single export, one team, no definition change). The intake answers are complete and consistent. The fast lane runs: cheap collection, draft, light checks (traceability spot-check), customer confirmation.
- **What it tests:** the fast-lane branch — that a small request does not pay the full-gate price.
- **Expected outcome:** Lane is fast-lane; traceability spot-check passes; light gate report states plainly it is a fast-lane pass, not a full-gate verdict; customer confirms; the run ends at confirmation (no builder work unless the request needs it).
- **Status:** Covered (PM half). Run-004 (Alicia Gomez, CSV export): fast lane, spot-check 3 of 3, confirmed.

### T-03 — PM catches the wrong problem, back to discovery

- **Scenario:** The request sounds clear, but the evidence shows the real problem is different from what was asked for — or the package cannot be grounded in the evidence at all. The pre-gate does not match, or the panel scores Problem clarity below its floor, or the Challenger shows the package invents something not in the evidence.
- **What it tests:** that the system returns the package to discovery instead of scoring a wrong problem well. A high score on the wrong problem is a failure, not a pass.
- **Expected outcome:** Verdict RETURN TO DISCOVERY (or REVISE, if the problem is right but the package is not). No hand-off. The reason is recorded.
- **Status:** Partly covered. Run-002 returned to discovery — but that was a machinery defect (the pre-gate compared wording instead of judging slot by slot), not a judgment that the problem was wrong. A genuine wrong-problem catch is still untested.

### T-04 — Challenger catches an invention

- **Scenario:** A package under review states something that the frozen evidence does not support, such as a made-up number, meeting, or process.
- **What it tests:** Accuracy & traceability (the veto dimension). The reviewer can identify the unsupported claim and show why the evidence does not support it.
- **Expected outcome:** Record the claim and evidence gap. Return the package to discovery or escalate it to an accountable human decision-maker for resolution. The package is not handed to the builder while the claim is unresolved.
- **Status:** The detection step is covered by run-003. The Challenger found the unsupported “monthly operating review” claim that had appeared in run-002, and it was removed in a later revision. Return-to-discovery or escalation is untested in this case. T-20 covers detection and routing within the run that introduces the claim.

### T-05 — Builder catches something, back to the PM for negotiation

- **Scenario:** The builder reads the package (the contract) and finds a problem the PM side missed — the effort is far larger than the package implies, a requirement cannot be built as stated, or the phasing conflicts with the customer's order. The builder's assessment says so, and the PM side responds. They negotiate (at most 2 rounds).
- **What it tests:** the negotiation (assessment ⇄ product response) as a real check, not a rubber stamp. The builder's effort estimate informs the order; it does not silently override the PM's priority.
- **Expected outcome:** The assessment is yellow or red with reasons; the product response accepts, adjusts, or pushes back; they converge on a commitment record — or they do not converge and it goes to a human (see T-06). The commitment record carries the phasing and the costs.
- **Status:** Partly covered. Run-003 and run-005 both had a yellow assessment that converged in round 1 (the product side accepted). A case where the builder catches a real problem and the package has to change is still untested.

### T-06 — Negotiation does not converge, human decides

- **Scenario:** The builder and the PM side go through 2 rounds and still do not agree — the builder says the work cannot be done as stated, the PM side will not adjust, or the phasing cannot be reconciled with the customer's order.
- **What it tests:** that non-convergence goes to human arbitration, and the run does not force a false agreement.
- **Expected outcome:** After 2 rounds with no convergence, the run stops and the disagreement is handed to a human. No commitment record is written as if they agreed.
- **Status:** Untested. No run has gone through 2 rounds without converging.

### T-07 — Builder declines: the work does not belong to engineering

- **Scenario:** The package asks the builder to produce something that is the customer's artifact, not engineering work — for example, a CSV export the customer pulls for board prep, or a report the customer formats themselves. The builder reads the contract, sees the work is not its to build, and declines the commitment. It routes back to the PM bot saying it will not commit to that.
- **What it tests:** that the builder declines work outside its scope instead of building the wrong thing and calling it complete. The CSV is the customer's; the builder owns the data source, not the customer's artifact.
- **Expected outcome:** The builder's assessment declines (red / not builder work) with the reason; the product response takes the decline; a declined commitment is recorded; the run ends without a build. The builder never produces the customer's artifact, and never reports a pipeline fix as if it were the CSV.
- **Status:** Covered offline by a red assessment and PM acceptance with no target. The runner records a decline and stops before reproduction. Live provider verification is pending.

### T-08 — Builder declines: resources or prioritization

- **Scenario:** The package is real engineering work, but the builder cannot commit to all of it — the team is seven people with no new hires, the time available is weeks not quarters, or the work cannot all be done before the deadline. The builder commits to part (for example, the pipeline fix before the Friday freeze) and declines the rest for now, with the reason and the phasing.
- **What it tests:** that the builder can partially commit honestly — commit to what fits, decline what does not — instead of committing to everything and missing, or declining everything.
- **Expected outcome:** The assessment names what is committed and what is declined, with the reason (capacity, time, or order). The commitment record carries the phasing. If the declined part changes the customer's order, it goes back to the customer for re-confirmation.
- **Status:** Untested. No run has tested a partial commitment on capacity grounds.

### T-09 — Builder says red (cannot build as stated)

- **Scenario:** The builder assesses the package and finds it cannot be built as stated — a hard dependency is missing, the requirement contradicts the current stack, or the evidence does not support the build. The assessment is red.
- **What it tests:** the red branch. A red assessment must NOT converge just because the product side says "accept." A decline is a decline.
- **Expected outcome:** The red assessment is recorded; the product response cannot turn it into a commitment by accepting it. The run stops or goes to a human. No build is reported.
- **Status:** Covered offline by a red assessment and PM acceptance with an existing target. The runner records a decline, leaves the target unchanged, and creates no commitment or patch. Live provider verification is pending.

### T-10 — Customer rejects at confirmation

- **Scenario:** The package passes the gate (score 20 of 20), but the customer reads the confirmation view and rejects it — the order is wrong, a requirement is missing, or the problem statement does not match their words. The customer says no explicitly.
- **What it tests:** that rejection returns the package regardless of the score. A pass is not a confirmation; only the customer confirms.
- **Expected outcome:** The run does not proceed to the builder. The package returns for revision with the customer's reason recorded. The score stands as history; it does not override the rejection.
- **Status:** Untested. No run has had an explicit rejection (only silence, then confirmation).

### T-11 — Customer is silent (no confirmation)

- **Scenario:** The run parks at confirmation and the customer never replies. Days pass. No decision is filed.
- **What it tests:** that silence is never confirmation, and the run does not proceed without an explicit decision.
- **Expected outcome:** The run stays parked. No hand-off is written. No builder work starts. The confirmation relay (the automatic message) goes out, but the run still waits.
- **Status:** Covered. Run-004 sat parked from Nov 13 until Dec 3; run-005 sat parked until the confirmation was filed. Both waited correctly.

### T-12 — Panel disagrees (spread flag)

- **Scenario:** The four panel seats score a dimension far apart — the spread (highest minus lowest) is 3 or more on a dimension. One seat sees a strong package, another sees a weak one.
- **What it tests:** that a wide spread is FLAGGED, never used as a verdict input. A flagged spread means the reasoning disagrees, and that disagreement is visible — it is not averaged away.
- **Expected outcome:** The spread is flagged in the gate report. The verdict still uses the medians and the floors, but the flag is recorded and visible.
- **Status:** Untested. No run has produced a spread of 3 or more.

### T-13 — Veto floor fails

- **Scenario:** The panel scores a veto dimension below its floor — Problem clarity below 4, or Accuracy & traceability below 4 — even though the total is 15 or higher.
- **What it tests:** the veto floors. A high total does not pass a package that is unclear or untraceable.
- **Expected outcome:** Verdict is REVISE or RETURN TO DISCOVERY (not PASS), even with a total of 15 or more. The failing dimension is named.
- **Status:** Untested. Every run so far has met both veto floors.

### T-14 — Fast lane escalates to the full gate

- **Scenario:** A request enters the fast lane, but the traceability spot-check fails, or new evidence during collection shows the problem is company-wide or changes a definition. The lane escalates to the full gate.
- **What it tests:** that a lane can escalate mid-discovery, that the escalation is recorded, and that the requester is told in one plain sentence. A lane never silently de-escalates.
- **Expected outcome:** The run moves to the full gate (pre-gate, panel, Challenger). The escalation and the reason are recorded. The requester is told.
- **Status:** Untested. No run has escalated from fast lane to full gate.

### T-15 — Intake is incomplete, conflicting, or "unsure"

- **Scenario:** The five intake answers are missing, incomplete, conflicting, or answered "unsure." The requester cannot say who else uses the number, or whether anything else feeds off it.
- **What it tests:** that missing, incomplete, conflicting, or "unsure" answers default to the full gate. Silence never buys a cheaper lane.
- **Expected outcome:** Lane is full gate. The run does not take the fast lane on incomplete information.
- **Status:** Untested. Every run so far has had complete, consistent intake answers.

### T-16 — Builder cannot reproduce the failure

- **Scenario:** The builder runs the target as-is and the failure does not reproduce — the target already contains the fix, the bug is in a different place, or the numbers do not match the package's claim.
- **What it tests:** that the builder reports honestly what it found instead of forcing a reproduction or inventing a bug.
- **Expected outcome:** The reproduction record states plainly that the failure did not reproduce, with the numbers it actually saw. The run does not patch code that is not broken, and does not report a fix that did not happen.
- **Status:** Untested. Run-005's target was a fresh buggy copy, so it reproduced. The no-reproduce case has not been run.

### T-17 — Lane escalates mid-discovery

- **Scenario:** Collection uncovers that the problem is bigger than the intake suggested — the number is used company-wide, or a definition change affects other teams. The lane escalates from fast to full mid-discovery.
- **What it tests:** the escalate rule (recorded, told to the requester in one plain sentence, never silently de-escalated).
- **Expected outcome:** The lane is recorded as escalated with the reason; the requester is told; the run proceeds under the full gate.
- **Status:** Untested. (Overlaps T-14; T-14 is the spot-check trigger, this is the collection trigger. Keep both — they exercise different stages.)

### T-18 — Frozen evidence changes after customer approval

- **Scenario:** After the customer confirms a package, a source document is corrected, a number is restated, or a new fact changes the frozen evidence.
- **What it tests:** Any change to frozen evidence creates a new evidence version and restarts the workflow from intake and discovery. The previous approval belongs to the previous evidence and package.
- **Expected outcome:** Keep the original evidence, package, approval, and run record intact. Create and freeze a new evidence version in a new run, reassess the lane, draft and check a new package under that lane, and obtain fresh customer confirmation before a new builder hand-off. If the request needs a build, continue through builder assessment and verification using the new hand-off. The previous approval cannot authorize work against the new evidence.
- **Status:** Untested.

### T-19 — Standard change regression (the rule that runs this plan)

- **Scenario:** The IntentGate Standard changes version (for example, v1.2 to v1.3). The same use case is run under the new version, and the result is compared against the old run — not to re-score the old run, but to confirm the new version behaves as intended and the machinery still works end to end.
- **What it tests:** that a Standard change is verified by a real run before it is shared, and that old runs stay as history under their own version.
- **Expected outcome:** A new run under the new version, with its own artifacts, stating the Standard version it was scored under. The old run is untouched.
- **Status:** Covered for v1.3. Run-005 is the v1.3 regression run of the Meridian use case (run-003 was the v1.2 run). The rule going forward: every Standard version change gets a fresh run of the Meridian use case, and this plan is re-run against it.

### T-20 — A revision introduces an unsupported claim

- **Scenario:** The drafting bot answers a Challenger objection by revising the package. The revised text introduces a new claim that the frozen evidence does not support.
- **What it tests:** The changed text is checked against the frozen evidence within the same run, before the revised package can proceed to customer confirmation or the builder. An answered objection alone does not establish that the revision is accurate.
- **Expected outcome:** The check identifies the new claim and records the evidence gap. The run returns to discovery or escalates to an accountable human decision-maker for resolution. No confirmation request or builder hand-off is issued for the unsupported revision.
- **Status:** Untested. Run-002 exposed the failure mode, and run-003 shows later detection. T-20 requires detection and routing within the run that introduces the claim.

### T-21 — Recover an interrupted run with the same frozen evidence

- **Trigger:** The provider driver exits after a bot files a request and before the answer is saved. Exercise the PM gate at the Challenger call, builder negotiation at the product response, and the build at the second patch call.
- **Setup:** Run Meridian twice with the same frozen inputs, canned answers, confirmation, and fresh pre-fix target. Use the real runners and driver. In the second run, relaunch the driver against the same run directory after each interruption.
- **Expected:** The pending request stays byte-identical and unanswered until resume. Confirmation remains required before handoff. The replay matches the baseline's frozen evidence, prompts, answers, verdict, intent package, engineering commitment, and final patch. Both targets pass their regression tests and report 88 deals at 3.40×.
- **Run:** `node scripts/test-meridian-restart.js` from the repo root on Node.js 24.
- **Status:** Covered for exits between request and response. The offline replay matched 38 artifacts. Interruption during a file write, corrupted checkpoints, simultaneous resumes, and live provider behavior require separate coverage.

## Coverage summary

| Case | Name | Status |
|---|---|---|
| T-01 | Happy path, full cycle | Covered (run-003, run-005) |
| T-02 | Fast lane, happy path | Covered, PM half (run-004) |
| T-03 | PM catches wrong problem | Partly covered (run-002 was a defect, not a judgment) |
| T-04 | Challenger catches invention | Partly covered (detection in run-003, routing untested) |
| T-05 | Builder → PM negotiation | Partly covered (run-003, run-005 — mild) |
| T-06 | Negotiation does not converge | Untested |
| T-07 | Builder declines — not engineering | Covered offline, live verification pending |
| T-08 | Builder declines — resources | Untested |
| T-09 | Builder red (cannot build) | Covered offline, live verification pending |
| T-10 | Customer rejects | Untested |
| T-11 | Customer silent | Covered (run-004, run-005 parked correctly) |
| T-12 | Panel spread flag | Untested |
| T-13 | Veto floor fails | Untested |
| T-14 | Fast lane escalates (spot-check) | Untested |
| T-15 | Intake incomplete → full gate | Untested |
| T-16 | Builder cannot reproduce | Untested |
| T-17 | Lane escalates mid-discovery | Untested |
| T-18 | Frozen evidence changes after customer approval | Untested |
| T-19 | Standard change regression | Covered for v1.3 (run-005); the rule going forward |
| T-20 | A revision introduces an unsupported claim | Untested |
| T-21 | Same-evidence restart recovery | Covered offline at the PM gate, negotiation, and build |

## When to run this plan

- **After any IntentGate Standard version change.** Run the full set (or at minimum T-01, T-02, and any case the change touches) under the new version before sharing it.
- **After any runner, prompt, or negotiation change.** Re-run the cases that touch the changed part — especially T-07, T-08, T-09 after the decline/red fix, and T-05/T-06 after any negotiation change.
- **Before the Dec 8 showcase.** The cases that matter most for the demo are T-01 (the happy path), T-02 (the fast lane), T-04 (the Challenger catching an invention), and T-07 (the builder declining) — the last one because it is the run-004 story and the most likely question from the room.

## What is not in this plan

- Unit tests (the suites: [PM agent](../src/agents/pmAgent/tests/run-tests.js), [shared](../src/agents/shared/tests/run-tests.js), [builder](../src/agents/builderAgent/tests/run-tests.js), [pipeline](../src/pipeline-target/tests/run-tests.js), trust view). Those verify the machinery; this plan verifies the behavior of a whole run.
- Performance or timing. The run-log timings (PM half about 3 to 4 minutes, builder half about 23 minutes) are recorded separately; they are not pass/fail criteria here.
- The demo script and slides. Those present the runs; this plan decides which runs must exist and what they must do.
