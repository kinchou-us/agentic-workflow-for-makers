# Agentic Workflow for Makers

A maker works directly with a customer, turns their request into a confirmed set of priorities and requirements, and follows it through to a tested first version. The PM bot drafts the brief. The customer confirms it. The builder bot assesses what engineering can commit to, then builds and verifies the change.

## The workflow

```mermaid
flowchart LR
    A["Customer problem<br/>and frozen evidence"]:::input
    B["PM bot drafts<br/>the intent package"]:::bot
    C["IntentGate checks<br/>the package"]:::gate
    D["Customer confirms<br/>the package"]:::human
    E["Builder bot assesses<br/>the commitment"]:::bot
    F["Builder bot builds<br/>and verifies"]:::bot
    G["Verified result"]:::result
    A --> B --> C --> D --> E --> F --> G
    classDef input fill:#e8eef7,stroke:#5b7aa6,color:#1a2433
    classDef bot fill:#e6f2e8,stroke:#5a8a64,color:#1a2b1e
    classDef gate fill:#fdf0d8,stroke:#b98a2e,color:#33270e
    classDef human fill:#f3e8f7,stroke:#8a5ba6,color:#2b1a33
    classDef result fill:#e0f0ee,stroke:#3d8a80,color:#12302c
```

Box colors: blue is the starting input, green is bot work, amber is the
IntentGate check, purple is the human decision, and teal is the verified
result.

Nothing is built before the customer confirms the intent package, and the
builder bot verifies its own change against the confirmed package before
calling the work done.

## Try Meridian

Meridian is a simulated customer. A sales stage rename left closed deals out of its reporting pipeline. In a live OpenAI rehearsal, the builder fixed the pipeline and verified that a backfill counted all 88 deals, up from 47.

From the repository root on Node.js 24:

```sh
node scripts/test-meridian-restart.js
```

Expected result:

```text
Restart recovery passed: 38 matching artifacts; 88 deals at 3.40x.
```

The offline test uses fixed responses and compares a baseline run with an interrupted run. It requires no model API key. Same-meeting delivery and hours saved are pilot goals.

- [Two-slide overview](docs/Maker_Experience.pdf)
- [Demo walkthrough](docs/Demo_Walkthrough.md)
- [PM bot rules](docs/IntentGate_Standard.md)
- [Builder bot rules](docs/Architecture_Review_and_Assessment.md#builder-authorization-and-decline)
- [What the customer saw: the confirmation request](results/meridian-live-rehearsal/confirmation/confirmation-request.md)
- [What the builder received: the confirmed intent package](results/meridian-live-rehearsal/handoff/customer-intent-package.md) and [the gate report](results/meridian-live-rehearsal/handoff/gate-report.md)
- [What the tests verified: the build report](results/meridian-live-rehearsal/build-report.md) and [the backfill verification](results/meridian-live-rehearsal/backfill-verification.json)
- [Live rehearsal evidence](results/meridian-live-rehearsal/README.md)
- [Test plan and coverage](docs/Test_Plan.md)
- [Live provider setup](docs/Provider_Benchmark.md)
