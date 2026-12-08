# Agentic Workflow for Makers

A maker works directly with a customer, turns their request into a confirmed set of priorities and requirements, and follows it through to a tested first version. The PM bot drafts the brief. The customer confirms it. The builder bot assesses what engineering can commit to, then builds and verifies the change.

## Try Meridian

Meridian is a simulated customer. A sales stage rename left closed deals out of its reporting pipeline. In a live OpenAI rehearsal, the builder fixed the pipeline and verified that a backfill counted all 88 deals, up from 47.

From the repository root on Node.js 24:

```sh
node scripts/test-meridian-restart.js
```

The offline test uses fixed responses and compares a baseline run with an interrupted run. It requires no model API key. Same-meeting delivery and hours saved are pilot goals.

- [Two-slide overview](docs/Maker_Experience.pdf)
- [Demo walkthrough](docs/Demo_Walkthrough.md)
- [PM bot rules](docs/IntentGate_Standard.md)
- [Builder bot rules](docs/Architecture_Review_and_Assessment.md#builder-authorization-and-decline)
- [Customer confirmation request](results/meridian-live-rehearsal/confirmation/confirmation-request.md)
- [Live rehearsal evidence](results/meridian-live-rehearsal/README.md)
- [Test plan and coverage](docs/Test_Plan.md)
- [Live provider setup](docs/Provider_Benchmark.md)
