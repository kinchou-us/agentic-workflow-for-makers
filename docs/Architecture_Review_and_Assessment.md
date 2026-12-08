# Architectural Review and Assessment

## What the project owner wants us to agree on

When the PM bot or builder bot stops and starts again within the same evidence version, it should continue from the same point with the same decision-relevant context. The project owner wants us to agree on what must be preserved, what the system should do when something changes, and how to prove that behavior. Muse, please correct my reading of the design and flag any tradeoffs or safeguards I missed.

## My understanding of the current design

The PM bot collects and freezes evidence, prepares the intent package, takes it through IntentGate, and waits for customer confirmation before handing off the package and gate report. The builder bot reads those two files, negotiates the engineering commitment, and verifies the build. Each bot has its own run folder. A process can exit while the run continues to exist on disk. If frozen evidence changes, the documented rule calls for a new evidence version and a fresh workflow. Our restart test holds the evidence version fixed.

For API-backed runs, the driver starts the selected bot. When a bot needs a model answer, it writes a request in its run folder and exits with an awaiting status. The driver sends the saved request to the configured provider adapter, files the answer, and starts the bot again with the same run folder. The bot validates the answer and continues. Human decisions still require an explicit response. The code calls this file protocol `in-session`. Muse supplied the answers during the demo, while the API driver supplies them through the same protocol. Each API call gets the prompt assembled for that step. The saved files carry the workflow’s state across calls and processes.

PR #31 and its current design

## High-level architecture assessment

**Verdict.** The architecture is a good foundation for the Meridian demo and a controlled second use case. Keep the PM bot and builder bot separate, keep their handoff explicit, and keep one provider adapter. Before unattended customer use or a larger panel of bots, make it clear who owns each decision, what permits a build to start, and how someone resolves a stopped workflow. Adding more bots now would multiply those ambiguities.

I compared the README on main with the version in PR #31 at `058d037`, and checked the PM and builder runners, negotiation code, and test plan. The **After** diagram describes the intended business workflow, including deployment and feedback. The **calls in order** diagram describes interactions among the components. PR #31 updates the latter to show the provider driver and file handoff. Some transitions drawn in the business workflow still need implementation or verification. Main README · PR #31 README

### Three findings for review

- **Permission to build.** The After diagram treats a red assessment as a refusal to commit as proposed. The reviewed negotiation code can still create a commitment if the product response accepts that red assessment. Fix and test this path first.
- **Who runs negotiation.** The calls-in-order diagram draws the product-response call from the PM bot. The builder runner coordinates negotiation and invokes the PM-role response. Show the role and the runtime separately so future bots have clear ownership.
- **Which transitions are implemented.** The After diagram shows re-confirmation, arbitration, and a production feedback loop. The reviewed implementation can record an escalation and stop, and Meridian demonstrates a verified patch on a simulated target. Confirm which return paths are implemented elsewhere and mark planned transitions directly on the diagram.

### What’s working

- **The PM and engineering roles have a meaningful boundary.** The PM bot grounds the intent in frozen evidence. The builder bot assesses feasibility and owns the build. The two-file handoff makes the approved intent inspectable, and the commitment record gives engineering a place to record scope, cost, and phasing.
- **Human judgment is placed at consequential decisions.** Customer confirmation and engineering review govern different things. IntentGate, evidence freeze, and bounded negotiation give the workflow identifiable points to stop or ask for a decision.
- **The provider is replaceable without rewriting either bot.** The file protocol gives the runners a common boundary and lets the same workflow use canned responses or an API adapter. T-21 gives us evidence that this can survive a process exit at the three checkpoints tested.

### Where the diagrams and implementation need to meet

| Area | Assessment | Proposed next move |
|---|---|---|
| **Permission to build** | The After diagram says a red assessment means engineering cannot commit as proposed. The negotiation code can still write a commitment when the product response accepts a red assessment. The test plan already identifies this in T-09. The artifact diagram also draws a direct package-to-builder arrow alongside the commitment arrow, which makes the required build input ambiguous. | Prioritize the red path. A confirmed package can enter engineering assessment. Only a valid engineering commitment should authorize implementation. Make the direct package input visibly reference-only or route it through the commitment step. Test that a red assessment plus “accept” produces no build. |
| **Who drives negotiation** | The calls diagram draws the product response as a call from the PM agent. The builder runner actually coordinates the negotiation and invokes the product-response stage inside its own run. The PM role and the process making that call are two different things. | Draw the builder runner as the coordinator and label the response as the PM role. Ask Muse whether a separate PM runtime is intentionally deferred and what would justify introducing one. |
| **How a stopped run moves forward** | The After diagram shows customer re-confirmation and human arbitration flowing back into a build. The implementation reviewed can stop and write an escalation record. That alone does not implement the return leg or establish who may authorize it. The README also describes a new workflow on changed frozen evidence, with that path still untested in T-18. | Define each transition in a small table: who acts, what decision record they write, which version it applies to, and what state comes next. Mark planned arrows in the diagram. Keep new evidence and re-confirmation of changed priorities explicit, with distinct routing rules. |
| **Delivery and feedback** | The After diagram shows an engineering review, customer acceptance, deployment, and a production feedback loop. Meridian demonstrates a verified patch for a simulated target. That does not establish a customer deployment workflow or the diagram’s “in hours” claim. | Mark the demonstrated endpoint and the future production loop. Route feedback that changes intent or evidence back through the PM bot and applicable approval gates. Measure velocity and quality across more than one case before presenting a general savings claim. |
| **Customer input and target boundaries** | Meridian’s canned evidence and planted-bug target make the demo repeatable. Broader use introduces different evidence sources, repositories, and risk levels. The layout should make visible where customer data can leave the workspace and where target code runs. | Define the smallest reusable entry contract and test it with one unrelated use case before building more connectors or agents. Include the permitted evidence sources, build target, acceptance checks, and who can approve or release the result. |

[Negotiation implementation](../src/agents/builderAgent/runNegotiation.js) · [Test plan](../docs/Test_Plan.md)

**Order I’d propose.** First fix and test authorization to build. Next reconcile both diagrams with the real negotiation and human decision paths. Then strengthen checkpoint integrity and test an unrelated case through the same boundaries. Keep the existing process model until measurements or deployment requirements justify changing it.

### Architecture questions for Muse

1. Which After-diagram arrows are implemented today, and which are target design? Where would you draw the boundary of the demo?
2. Was it intentional for the builder runner to coordinate the PM-role response? Which responsibilities should stay with that runner if we add more bots?
3. What exact artifact and decision authorize a build after a red assessment, changed customer priorities, or arbitration? Who is authorized to file each decision?
4. When customer or production feedback changes the agreed problem, priorities, or success criteria, where does it re-enter the workflow? When is an engineering-only fix sufficient?
5. What would you use for the first non-Meridian case, and which claims should that case prove before we expand to customer repositories?

## Restart recovery and context integrity

I ran the real PM bot, builder bot, and driver on Meridian twice with the same frozen evidence and canned model answers. In the second run, I stopped the driver before it saved the answer at three points: the PM Challenger call, the builder’s product-response call during negotiation, and the second patch call. The two runs matched across 38 compared artifacts, including prompts, answers, frozen evidence, the verdict, the handed-off intent package, the engineering commitment, and the final patch. Both target test suites passed, with 88 deals counted and 3.40× coverage. T-21 records this offline test. It covers exits between request and response. Partial writes, changed files, simultaneous restarts, and live providers still need coverage. [T-21 test plan](../docs/Test_Plan.md#t-21--recover-an-interrupted-run-with-the-same-frozen-evidence)

| Finding | What I observed | What I think we should discuss |
|---|---|---|
| Context integrity | The runner can write the pending prompt again when there is no answer. It reproduced identical bytes in T-21. If an input or a template changed between launches, a rebuilt prompt could differ under the same call ID. That is a possible failure, and T-21 did not produce it. | Decide whether a saved request is authoritative. My starting proposal is to reuse it if its required inputs still match and stop with a clear explanation if they do not. Also define what a later stage must carry forward when it creates a genuinely new prompt. |
| Checkpoint recovery | The driver writes responses directly to their final paths with exclusive creation. That prevents overwriting an existing response, but a process interruption during a write can leave an incomplete file at that path. Two drivers can also reach the provider before either creates the response file. | Consider publishing complete responses atomically and allowing one driver at a time per run folder. Agree on what to do if the provider answered but the local response was never committed. |
| Security and privacy | The driver removes the two provider keys from the bot process environment. The run folder still contains prompts, evidence, and raw answers, and the builder runs target code and tests. | Define who can read or retain run folders, what can be sent to providers, and what filesystem access and environment variables target code needs before this runs on customer repositories. |
| Performance | The driver launches a fresh Node process for each answer. Restarts can repeat checkpoint reads, and an interrupted request can cost another provider call. I have no timing breakdown showing a meaningful bottleneck. | Measure startup, checkpoint work, and provider time independently before changing the process model. |

## Questions for Muse

1. What drove the original decision to exit and relaunch the bots? Was it mainly for human approval, for the demo’s file handoff, or to make failure recovery simpler? What would a long-lived process make easier or harder?
2. What is the authoritative state at each stop? Which files must survive a restart at the PM gate, in negotiation, and after the builder starts applying a patch? Are there any decisions kept only in memory?
3. Is rewriting an unanswered prompt intentional? If it supports correction or retries, when should the system preserve the same call ID, and when should it create a new request? Can you point to the code or a recorded run that shows the intended distinction?
4. Should changing a template, approved package, negotiation record, provider setting, or code revision while a run is paused block continuing? Which changes are intentional workflow actions, and who authorizes them? For frozen evidence, my understanding is that a change always starts a new evidence version and workflow.
5. After an answer has been filed, how should the bot establish that the answer belongs to the exact request it is about to process? What should the operator see if a request or response is missing, incomplete, or inconsistent?
6. Does the intended deployment guarantee one active driver per run folder? If two launches can overlap, where should we enforce that rule? How should an operator recover a run after a crash?
7. What assumptions did the design make about trusted target code and local run folders? Which of those assumptions hold when a customer supplies the repository and evidence?
8. Which of these gaps would you fix before the next demo, and which can wait for unattended or customer use? What evidence would change your priority?

## Findings agreed in review

The current PM bot and builder bot boundary, two-file handoff, pause-and-resume protocol, and provider adapter remain the working design. The builder runner intentionally coordinates negotiation. It requests a product judgment using the PM role and records the response through the same model-call protocol.

1. **Before the showcase, fix authorization to build.** A red assessment requires an explicit decline or escalation. An `accept` response cannot authorize implementation against that red assessment. Add a regression test that proves no build starts, and cover the decline path without a target or reproduction step (T-07 and T-09).
2. **Before the showcase, reconcile the README diagrams.** Show the builder runner coordinating the PM-role response. Mark the verified patch and build report as the demo boundary and identify planned paths for re-confirmation, return from arbitration, deployment, and production feedback. Present time savings as a hypothesis to measure.
3. **After the showcase, close the recovery and deployment gaps.** Preserve and verify an issued request across process restarts. Test changed inputs and incomplete writes. Evaluate one-driver enforcement and isolation of real customer data and target code before unattended use. Use a second, low-risk case to test whether the same workflow works outside Meridian.

A change to frozen evidence starts a new evidence version and workflow. When the evidence stays the same but the approved priorities or scope change, record a new package version and require customer re-confirmation before building. For arbitration, define an explicit decision record and a return transition before enabling the build to continue.

Review discussion

## Workflow records and run folders

The table follows the current offline Meridian workflow. Paths are relative to the benchmark's parent folder. Each bot maintains its own `run-log.jsonl` in event order. Its `mind-calls/` folder holds the exact request, response, and metadata for each model call. The event log tells readers what happened, the stage records tell the runners what was decided, and handoff files carry what the next bot needs to act on.

| Step | Record or output |
|---|---|
| PM intake and triage | `pm/intake-record.md` and `pm/intake-classification.json` |
| Collect and freeze evidence | `pm/collection/`, `pm/collection-record.json`, `pm/frozen-evidence/evidence-manifest.json`, and `pm/evidence-readiness.md` |
| Draft, validate, and score | `pm/customer-intent-package.md`, `pm/template-validation.json`, `pm/pregate-record.json`, `pm/panel-record.json`, Challenger records, and `pm/gate-verdict.json`. The fast lane uses `pm/traceability-spot-check.json`. |
| Human decision and customer confirmation | `pm/human-decision.json` when required after recheck. `pm/confirmation-request.md`, `pm/confirmation-decision.json`, and `pm/confirmation-record.json` capture the customer approval step. |
| Forward handoff | `pm/handoff/customer-intent-package.md` and `pm/handoff/gate-report.md`. The builder writes `builder/handoff-validation.json`. |
| Assess, negotiate, and commit or escalate | `builder/engineering-assessment-round-*.json`, `builder/product-response-round-*.json`, and `builder/commitment-record.md` or `builder/escalation-record.md`. |
| Build and verify | `builder/reproduction-record.json`, per-round diagnosis, patch, and test records, `builder/backfill-verification.json`, and `builder/build-report.md`. |

```text
$RUN/
├── pm/                            PM bot --run-dir
│   ├── run-log.jsonl
│   ├── mind-calls/
│   ├── frozen-evidence/
│   └── handoff/                   Confirmed package + gate report
├── builder/                       Builder bot --run-dir
│   ├── run-log.jsonl
│   ├── mind-calls/
│   └── commitment-record.md
└── target/                        Working copy the builder patches and tests
```

The shared parent is the benchmark layout. The builder is given the forward handoff path explicitly.

## Planned builder-to-PM return handoff

The PM suggests workstreams from the evidence, and the builder supplies the technical breakdown, dependencies, effort, and feasible commitment. The builder generates the human-readable commitment record and a schema-validated JSON companion from the same data, including when work is declined or parked. The JSON accounts for each piece by stable item ID and links it to the originating package version and requirement. It records disposition, reason, dependencies, and owner or next decision. The PM records a follow-up decision for every unresolved item. Exact filenames for the JSON companion and PM follow-up records are still open. Real Jira ticket creation is separate; stable IDs support updating the same tickets on retry.

For the agreed example, the builder returns two committed engineering pieces, one deferred for capacity, and one dashboard piece that needs another team. The PM owns the product tradeoff and routing. The builder owns feasibility, engineering commitment, and the pre-build gate. Independent committed work can proceed within already approved scope. A dependency or scope change that affects approval parks the affected build.

**Cap the return leg at two builder returns.** The initial builder outcome is return one. The PM can close, escalate immediately, or send one specific counterproposal for a factual correction or a concrete option such as phasing. The builder's reassessment is return two. The PM then closes or escalates. This cap applies to the return leg and does not add rounds to the builder's existing internal negotiation.

```mermaid
sequenceDiagram
    participant PM as PM bot
    participant B as Builder bot
    actor H as Human decision owner

    PM->>B: Confirmed package and gate report
    B-->>PM: Return 1 — commitment record and JSON companion
    opt One targeted correction or counterproposal
        PM->>B: Request bounded reassessment
        B-->>PM: Return 2 — updated outcome
    end
    alt PM can close the return leg
        Note over PM: Record routing, deferral, or re-confirmation needed
    else A decision remains unresolved
        PM->>H: Escalate with options, impact, and required decision
        H-->>PM: Record decision and authority
    end
    Note over B: Enforce the pre-build gate before affected work proceeds
```

A factual misunderstanding or a concrete alternative can use the one reassessment. Escalate unresolved judgment to the human who owns it. Engineering capacity goes to the engineering lead, cross-team ownership requires confirmation from the receiving team, and a product-versus-capacity dispute can go to the accountable arbitrator. If approved priorities or scope change, the customer or designated approver re-confirms the new package version. Changed frozen evidence starts a new workflow. Closing this return leg still leaves routed work visible with its follow-up owner.

Extend T-08 to cover partial commitment, different reasons for unresolved work, a dependency that parks the build, idempotent PM follow-up, and a second builder return that must close or escalate without a third round.

Return handoff agreement

## Builder authorization and decline

The builder validates the confirmed PM handoff and negotiates before requiring a code target. A green assessment can commit as proposed. A yellow assessment can commit after the PM-role response accepts it without changing approved priorities. Only an authorized commitment reaches reproduction and patching.

If the PM-role response accepts a red assessment, the builder records its decline in `declined-commitment.md` and logs the outcome. It exits with `DECLINED` before asking for a target. A counterproposal can use the remaining negotiation round. If negotiation does not converge or changes customer priorities, the existing escalation path stops the build. A legacy saved commitment without an eligible verdict is also stopped for review.

After a valid commitment, a missing target returns `TARGET_REQUIRED`. Re-running with a working copy can continue from the recorded commitment. This behavior covers the package-level decline. Per-item partial commitments, the automated builder-to-PM return handoff, and Jira integration are planned separately.

The runtime rules live in `runNegotiation.js` and `runBuilderAgent.js`. See [T-07 and T-09](Test_Plan.md) for the offline refusal and no-target checks.
