# Demo Walkthrough — AI Product Engineering

*Speaking notes for an engineering leadership audience. Meridian is a simulated customer. The walkthrough shows how approved product intent reaches a verified engineering result.*

**One-sentence version.** We took a simulated customer problem from frozen evidence to an approved intent package and a tested code change, and verified the workflow live on OpenAI. The PM bot drafted the package, a human approved what engineering should build, and the builder bot delivered and tested the fix.

## Open before the walkthrough

- [README workflow and runtime diagrams](../README.md#the-workflow--before--after)
- [Meridian benchmark guide](Provider_Benchmark.md) and [live rehearsal artifacts](../results/meridian-live-rehearsal/README.md), including the confirmation request, two-file handoff, and build report
- Live PM verification and live builder verification

## Walk through Meridian

| Step | What to show | What to say |
|---|---|---|
| **1. Start with the customer problem** | The Before diagram and Meridian evidence | Marcus spends about two hours each Monday rebuilding numbers because he cannot trust the dashboard. The workflow starts with the evidence behind that pain. |
| **2. Show what the PM bot produces** | The After diagram, intent package, and gate report | The PM bot drafts the problem, priorities, requirements, and success measures from frozen evidence. IntentGate checks whether it is the right problem and whether the package is supported. The live rehearsal selected v1.3. |
| **3. Show the human decision** | The confirmation request, then the recorded decision and two-file handoff | The request shows Pending until the customer responds. In the live rehearsal, the operator explicitly approved the simulated package. The builder then received the approved package and gate report. |
| **4. Show engineering’s decision** | The calls-in-order diagram and commitment record | The builder runner coordinates negotiation and invokes the PM-role response. The PM owns the product tradeoff. The builder owns feasibility and the engineering commitment. Green or accepted yellow can authorize the build. An accepted red assessment records a decline without needing a target or changing code. |
| **5. Show the verified result** | The builder’s test output and build report | Live OpenAI reproduced 47 deals at 2.90× coverage. After two build rounds, the tests passed and the backfill verified 88 of 88 deals at $3.4M and 3.40× coverage. This is the Meridian rehearsal endpoint. |
| **6. Explain what comes next** | The planned arrows in the After diagram | The structured return handoff, arbitration return, deployment, and production feedback are planned. Time savings are a hypothesis to measure across cases. |

## If asked about evidence or scope

- **Which models have you verified?** The workflow has used Muse in-session to supply answers through the same file protocol. Muse and Codex independently reproduced the offline replay with canned answers. OpenAI was verified live through the API adapter with `gpt-5.4-mini`. The Meta Model API is a candidate for future verification.
- **What does human approval govern?** It confirms the intent before handoff. Engineering then decides what it can commit to. The live CSV decline test showed that an accepted red assessment can finish without a code target or patch. Decline verification
- **What did testing catch?** A Challenger response used the wrong shape, a confirmation request showed a model-written approval, and a builder patch targeted a nested copy instead of the active file. Each became a tracked defect with regression evidence. Challenger fix · Confirmation fix · Builder fix
- **What about v1.4?** The Standard documents a fresh workflow when frozen evidence changes. That behavior is outside the verified v1.3 rehearsal and has its own case in the [Test Plan](Test_Plan.md).


If there is time, open the trust view and show a metric with its definition and health, then replay the simulated stage-rename incident to show the alert. The trust view illustrates the product experience. The live builder evidence above demonstrates the verified pipeline repair.

If a live run or demo page is unavailable, walk through the retained confirmation request, approved handoff, and build report. If time is short, tell the story in three steps: Marcus’s problem, the human-approved handoff, and the verified repair.

