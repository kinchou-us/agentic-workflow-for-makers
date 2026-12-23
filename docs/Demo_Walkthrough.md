# Demo Walkthrough — AI Product Engineering

*Speaking notes for an engineering leadership audience, and a self-guided path for readers on their own: every step links to the actual artifact, so no presenter is needed. Meridian is a simulated customer. The walkthrough shows how approved product intent reaches a verified engineering result.*

**One-sentence version.** We took a simulated customer problem from frozen evidence to an approved intent package and a tested code change, and verified the workflow live on OpenAI. The PM bot drafted the package, a human approved what engineering should build, and the builder bot delivered and tested the fix.

## Open before the walkthrough

Start with the [workflow diagram in the README](../README.md#the-workflow), then follow the evidence in the order it was produced:

1. **What the customer saw** — the [confirmation request](../results/meridian-live-rehearsal/confirmation/confirmation-request.md), showing the package as Pending until the customer responded.
2. **What the builder received** — the two-file handoff: the [confirmed intent package](../results/meridian-live-rehearsal/handoff/customer-intent-package.md) and the [gate report](../results/meridian-live-rehearsal/handoff/gate-report.md).
3. **What the tests verified** — the [build report](../results/meridian-live-rehearsal/build-report.md) and the [backfill verification](../results/meridian-live-rehearsal/backfill-verification.json).

Background, if wanted: the [Meridian benchmark guide](Provider_Benchmark.md) and the [live rehearsal evidence index](../results/meridian-live-rehearsal/README.md).

## Walk through Meridian

| Step | What to show | What to say |
|---|---|---|
| **1. Start with the customer problem** | The [workflow diagram](../README.md#the-workflow) and the Meridian evidence in the [live rehearsal index](../results/meridian-live-rehearsal/README.md) | Marcus spends about two hours each Monday rebuilding numbers because he cannot trust the dashboard. The workflow starts with the evidence behind that pain. |
| **2. Show what the PM bot produces** | The [intent package](../results/meridian-live-rehearsal/handoff/customer-intent-package.md) and [gate report](../results/meridian-live-rehearsal/handoff/gate-report.md) | The PM bot drafts the problem, priorities, requirements, and success measures from frozen evidence. IntentGate checks whether it is the right problem and whether the package is supported. The live rehearsal used version 1.3 of the IntentGate Standard (the PM bot rules). |
| **3. Show the human decision** | The [confirmation request](../results/meridian-live-rehearsal/confirmation/confirmation-request.md), then the two-file handoff the builder received | The request shows Pending until the customer responds. In the live rehearsal, the operator explicitly approved the simulated package. The builder then received the approved package and gate report. |
| **4. Show engineering’s decision** | The [builder authorization and decline rules](Architecture_Review_and_Assessment.md#builder-authorization-and-decline) | The builder runner coordinates negotiation and invokes the PM-role response. The PM owns the product tradeoff. The builder owns feasibility and the engineering commitment. Green or accepted yellow can authorize the build. An accepted red assessment records a decline without needing a target or changing code. |
| **5. Show the verified result** | The [build report](../results/meridian-live-rehearsal/build-report.md) and [backfill verification](../results/meridian-live-rehearsal/backfill-verification.json) | Live OpenAI reproduced 47 deals at 2.90× coverage. After two build rounds, the tests passed and the backfill verified 88 of 88 deals at $3.4M and 3.40× coverage. This is the Meridian rehearsal endpoint. |
| **6. Explain what comes next** | The end of the [workflow diagram](../README.md#the-workflow) | The structured return handoff, arbitration return, deployment, and production feedback are planned and are not in this repository. Time savings are a hypothesis to measure across cases. |

## If asked about evidence or scope

- **Which models have you verified?** The workflow has used Muse in-session to supply answers through the same file protocol. Muse and Codex independently reproduced the offline replay with canned answers. OpenAI was verified live through the API adapter with `gpt-5.4-mini`. The Meta Model API is a candidate for future verification.
- **What does human approval govern?** It confirms the intent before handoff. Engineering then decides what it can commit to. The live CSV decline test showed that an accepted red assessment can finish without a code target or patch.
- **What did testing catch?** A Challenger response used the wrong shape, a confirmation request showed a model-written approval, and a builder patch targeted a nested copy instead of the active file. Each became a tracked defect with regression evidence.
- **What about version 1.4 of the Standard?** It documents a fresh workflow when frozen evidence changes. That behavior is outside the verified version 1.3 rehearsal and has its own case in the [Test Plan](Test_Plan.md).


To see it run without a presenter, use the offline command near the top of the [README](../README.md#try-meridian). Expected result: `Restart recovery passed: 38 matching artifacts; 88 deals at 3.40x.` It needs no model API key.

If time is short, tell the story in three steps, opening one artifact per step: Marcus’s problem ([confirmation request](../results/meridian-live-rehearsal/confirmation/confirmation-request.md)), the human-approved handoff ([intent package](../results/meridian-live-rehearsal/handoff/customer-intent-package.md) and [gate report](../results/meridian-live-rehearsal/handoff/gate-report.md)), and the verified repair ([build report](../results/meridian-live-rehearsal/build-report.md)).

