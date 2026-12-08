# IntentGate Standard — v1.4

*Status: v1.4, Dec 3, 2026. A change to frozen evidence starts a new run with fresh customer confirmation (D-004). The v1.3 scoring factors, floors, and pass rule still apply. Historical runs retain the Standard version they used. The v1.4 restart is specified here and has yet to be implemented and verified in the runner.*

**What this is.** The ruler for the pre-code gate: the criteria, scoring method, and pass rules a customer intent package must satisfy before any code is written.

**What it judges — the customer intent package, never the solution.** The gate judges intent only: the problem statement, priorities, constraints and non-goals, requirements, and success metrics — plus a short value statement, which informs the pre-gate and the customer but is not scored (Decision log, D-001). It never judges, suggests, or smuggles in a solution. Solution design belongs to the builder, after the gate passes. A package containing solution language ("build a dashboard that…") is not being helpful — it is dodging the problem question, and it scores down for it. Constraints are not solutions: "the warehouse stays" is intent; "build a dashboard" is a solution wearing intent's clothes.

**What it is judged against.** Two inputs, and only two: the **customer intent package** (the thing under test) and the **customer evidence** (the facts — the raw discovery material the package was built from, with its intake metadata). No scorer may use outside knowledge about what the package "probably meant."

## The roles — one set of words, used the same way everywhere

- **Customer** — the person whose problem it is. The intent in the package is theirs: they are the final authority on what the package says, and their words are the evidence everything is checked against. Where a requirement carries a named accountable owner, that owner is named from the customer's side.
- **Requester** — whoever raised the request. Often the customer; sometimes a sponsor filing on the customer's behalf. The requester answers the intake questions and may appeal their lane — nothing more. Raising a request confers no authority over what the package says.
- **Drafting run** — the agent run that produces the customer intent package from the frozen evidence, and answers for it at the gate: it answers the Challenger's objections (accept and re-draft, or rebut with a citation), presents counter-evidence the panel missed, and produces a new package version whenever the gate returns one. There is no human delivery lead before the build; the delivering side's engineers enter after the build, at the team build review.
- **Panel and Challenger** — the seats that check the package (described below). They judge the package; they never edit it, and they never edit the evidence.

The through-line: the drafting run produces the package, the customer owns what it says, and the evidence settles every dispute. No one argues a package past the evidence — the aim is intent that is true, not a package that passes.

## The evidence freeze

Discovery ends at a freeze: the customer evidence is stored complete and given a version, and only then does drafting begin. Drafting is a separate run, *outside* the discovery stage, whose only inputs are the frozen evidence and the templates — never the discovery run's working memory. The separation is the accuracy mechanism: the gate compares the package against the evidence, and that comparison is honest only if the two were produced separately, from the same frozen words. Governance is what makes the AI's output checkable.

New raw inputs from the requester, and any correction to frozen evidence, create a **new evidence version** — nothing is edited in place. Every run is cited by three versions together (this standard's version, the evidence version, the package version), so any score can be re-derived against the exact words it was scored from. Lane changes follow the same discipline: free while evidence is still being gathered; after the freeze, an escalation is an appeal-level event, recorded like one.

Whenever frozen evidence changes, including after customer confirmation, restart the workflow from intake and discovery in a new run. Reassess the lane, freeze the new evidence version, and draft and check a new package under that lane. Obtain fresh customer confirmation before handing off work to the builder. The previous evidence, package, confirmation, and run record remain intact. The previous confirmation applies only to the package and evidence version it covered.

## Step 0a — Triage: the system sets the lane, never the requester

Blast radius — how far a wrong outcome travels — is a fact about dependencies and consequences, and the requester is the worst-placed person to judge it: they see their need, not the systems their need touches. So the requester never classifies their own request. At intake they answer five questions about their own world, in plain words, captured with the evidence. The questions live on the request template itself — the same templated intake the requester completes when raising the concern — so answering them is part of raising the request, never a separate interrogation after the fact:

1. Who uses this besides you — just you, your team, other teams, the whole company, or customers?
2. If this were wrong for a day, what happens — nothing much, some rework, a bad decision, or leadership/customers see it?
3. Does anything else feed off it that you know of — other reports, other systems, an AI tool?
4. One-time need, or ongoing?
5. Does it change how something gets *defined or calculated* for others, or just show the same numbers a different way?

The gate classifies **at intake, as the opening step of the discovery stage**, from those answers plus what the delivering side already knows about dependencies. The lane therefore routes the rest of the discovery stage (below) and the drafting that follows. Two lanes:

- **Fast lane** — reversible, small reach: light checks only (problem declared, traceability spot-checked on the must-solve requirements, customer confirms). A fast-lane request should clear in minutes. If a spot check fails, the package escalates to the full gate.
- **Full gate** — anything company-wide, customer-facing, consumed by an AI tool, hard to reverse, or changing a shared definition. Full panel, full scoring, the Challenger, the works.

**The lane routes discovery, not just checking.** The discovery stage holds two kinds of steps. Cheap, mechanical ones run for every request, on both lanes: the request template itself, harvesting the customer's existing tickets and messages, and pulling whatever telemetry already exists. Expensive ones spend the scarcest input the loop has — the customer's time: follow-me-home sessions and Q&A rounds with the customer. Those run **only on the full gate**; on the fast lane they are skipped entirely, and the package is drafted from what the customer has already said in their existing channels. A mid-stage escalation is what unlocks them: the lane upgrade and the expensive steps arrive together.

Conflicting or unsure answers route to the full gate: under-classifying is the dangerous error; over-classifying costs minutes. Discovery may **escalate** a lane when the evidence shows a bigger blast radius than the intake answers suggested — the escalation and its reason are recorded, and the requester is told in the same one plain sentence. A lane is never silently de-escalated mid-flight. The requester hears the lane in one plain sentence ("This one needs a closer look, because the same number feeds two other teams' reports") and may appeal it; the appeal and its outcome are recorded. Rigor is proportional to blast radius — that is what keeps the gate fast enough that nobody routes around it.

## Step 0b — Pre-gate: the Right Problem check

Before any scoring, each panel seat independently writes down the top problem it sees in the evidence, plus the runner-up it rejected and why. Seats state their problem in the same fixed slots the package must use — **who hurts, the painful moment, the underlying cause, the cost of leaving it unsolved** — with citations. Where the seats converge is the panel's pick.

The package declares its problem up front, in a fixed format: **who hurts, the painful moment, the cost of leaving it unsolved, citations.** Each seat then answers one question — *is the package solving the panel's problem?* — judging sameness by sufferer, moment, and underlying cause, never by keywords.

**When the seats disagree.** Seats disagreeing is information, not a malfunction — but the disagreement is sorted before anyone acts on it. Sameness is judged slot by slot, never by wording: two statements that agree on sufferer, moment, and cause are the same problem however differently they are phrased, and that divergence is collapsed without involving the customer.

What survives the slot comparison is one of two things:

- **Different altitude.** The seats name the same pain at different depths — one names the symptom, another the cause beneath it. The tell is the runner-ups: one seat's top problem appears as another's runner-up. This is not an evidence shortage, and nobody is sent away for more of it; it is a scope choice, and it belongs to the customer. The gate asks one question — *which of these do you want solved?* — and the answer sets the panel's problem.
- **Genuinely different problems.** Different sufferer, moment, or cause. The panel writes a *divergence memo*: the candidate problems in slot form, the slot they differ on, and, for each seat, what it had to infer because the evidence did not say. The memo turns the disagreement into **one discriminating question** to the customer — the single question whose answer separates the candidates. Not a request for "more evidence" in general, and never a request to reword anything: evidence is the raw record, and it is only ever added to. The customer's answer arrives as a new evidence version, and the pre-gate re-runs on it.

The seats never settle a disagreement among themselves by voting: a majority decides whether the *package* matches the panel's problem, but when the readers disagree about what the evidence says, the remedies are the customer's ruling or better evidence — not a show of hands. And the question is always framed as what the evidence fails to settle, never as the requester explaining badly; the system carries that burden, the same as at triage. How often seats diverge is reported alongside the mismatch rate — a high divergence rate indicts the discovery stage's evidence, not the panel.

**What the customer receives.** In neither case does the customer see the machinery — no memo, no seats, no scores; the divergence memo ships inside the gate report only. What reaches the customer is one short, plain note:

- *Altitude:* the candidate problems stated as pains in the customer's own words, and one ask — which of these should this request solve? A "neither" answer is always available; the customer is the final authority on their problem.
- *Genuinely different:* one question about the customer's own world whose answer separates the candidates — never a menu of the candidates (that would lead the witness), and never a request to reword anything. The answer arrives as a new evidence version, and the pre-gate re-runs.

The question goes to the customer even when someone else filed the request; the requester receives a one-sentence status — the same plain-notice pattern as the lane explanations.

- **Match** → scoring proceeds.
- **Partly** (right problem, extra scope) → not a mismatch; the extra scope is handled under Prioritization logic.
- **Mismatch** (majority "no") → **Return to Discovery**, traveling with a *problem mismatch memo*: the panel's problem, the package's problem, the evidence for each. Three doors follow, and the drafting run works them in order: re-draft the problem from the evidence and resubmit as a new version; present counter-evidence the panel missed; or escalate to the customer, who is the final authority on which problem is theirs. If neither re-drafting nor counter-evidence settles the mismatch, escalation is not optional — what the problem means is the customer's to settle, never the drafting run's. A mismatch is a measurement, not a failure to hide — the first-pass mismatch rate is reported like every other headline number.

## The panel

Four scoring seats plus one Challenger. All see the same two inputs plus this standard, and score or challenge independently.

**Scoring seats:**

- **PM — Strategy.** Hunts for solution-in-search-of-a-problem framing and weak problem selection — is this the most valuable problem the evidence offers?
- **PM — Delivery.** Tests priorities and sequencing against the constraints stated in the evidence (team size, timeline, stack).
- **PM — Customer Advocate.** Reads only as the customer would. Does the package solve the pains the customer actually described, in words the customer would recognize as their own?
- **Customer Persona.** A pre-score in the customer's voice — what this customer, on this evidence, would nod at and what would make them frown. A *signal*, not the gate's customer test: the real customer confirmation is a separate step (below), because confirming intent is a different act from grading a document.

Every score carries a one-line justification, and any deduction must name what it checked. Any deduction on Accuracy must cite the evidence it checked against — no citation, no deduction stands.

**The Challenger (non-scoring).** One seat whose only job is the strongest written case *against* the package: wrong problem, a requirement nobody should have accepted, transcription instead of thinking, a solution smuggled into problem language, a value claim stretched past what the evidence supports. Its output is a short challenge memo — evidence-cited objections, issued before the verdict. The drafting run must answer every objection: accept and re-draft, or rebut with a citation. **Unanswered objections block a pass.** The memo and the answers ship inside the gate report, so it is always true, in writing, that someone argued against this package.

## The four dimensions

Each scoring seat scores each dimension 1–5. The dimension score is the **median** across seats. Anchors:

**1. Problem clarity** *(veto dimension).*

*Measures: whether the problem itself is clear and real — who hurts, the moment it bites, and the cost of leaving it unsolved, stated as pain with no solution smuggled in. **Floor: 4 (veto)** — a median below 4 fails the package outright, whatever the total.*

Scored from four checkable parts: (a) a **named sufferer** — a specific person or role, not "users"; (b) a **painful moment** — a concrete situation where it bites; (c) the **cost of leaving it unsolved**, stated from the evidence; (d) **pain, not solution** — the statement targets the underlying pain and contains no smuggled solution language. 5 = all four strong. 4 = all present, one thin. 3 = two or three present, or the sufferer or moment is vague. 2 = a solution wearing a problem costume. 1 = contradicts the evidence, or nobody identifiable hurts. A seat's score must name which parts failed.

**2. Accuracy & traceability** *(veto dimension).*

*Measures: whether the package is faithful to the evidence in both directions — nothing invented, and nothing material dropped. **Floor: 4 (veto)** — a median below 4 fails the package outright, whatever the total; failing through invention also returns the package to discovery (see Verdicts).*

Accuracy runs in both directions: **nothing invented** and **nothing material dropped**. Every requirement carries a trace, and traces come in two grades. A **direct** trace cites a person, an artifact, and their words (attribution is captured as evidence metadata at intake — it is never the requester's paperwork burden). An **inferred** trace connects dots the customer left scattered: allowed, often valuable — but it must be *labeled* as an inference, show the fragments it connects, and be explicitly confirmed by the customer. In the other direction, a material need in the evidence must show up in the package — or show up in the selection record as deliberately cut, with a reason. Absent from both means silently dropped, and that is a deduction here, not a shrug. 5: every requirement traces, directly or as a labeled inference; zero invented requirements; every material need is represented or visibly cut; every term means what the customer means by it. 3: most requirements trace and most material needs are represented; one or two unsupported additions, or one material need silently dropped. 1: requirements contradict the evidence, any requirement is fabricated wholesale, an inference is dressed up as a stated fact, or major stated needs are missing. Statements in the evidence tagged *unattributed* ("someone mentioned…") can support context but can never be the sole basis for an expensive or hard-to-reverse requirement — for those, the gate asks "who owns this need?" instead of failing the package.

**3. Prioritization logic.**

*Measures: the discipline of choice — whether the order is explained factor by factor, from the frozen evidence, and the selection record shows what was considered, kept, and cut, and why. **Floor: 3** — a median below 3 fails the package.*

The order is scored on five factors, each checked against the frozen evidence: (1) **pain severity and frequency** — how badly it hurts, and how often; (2) **reach, weighted by who it is** — how many are affected, and whether they are the people the business runs on; (3) **impact on the current outcome** — what changes for the outcome the team cares about now if this is solved; (4) **cost of delay** — what the pain costs if it continues unsolved; (5) **confidence of the evidence** — how solid the evidence behind the factor is. The score is a discussion aid, never a verdict: the package shows the per-factor evidence alongside the order, so the customer can challenge a factor instead of arguing with a verdict.

The customer's order is the starting point. The drafting run takes the customer's stated order, checks it factor by factor against the frozen evidence, and proposes a different order only when the frozen evidence itself states a dependency conflict or the factor evidence plainly contradicts the customer's order. Any proposed change carries its evidence trace and goes back to the customer for re-confirmation at the confirmation step. The order never changes silently. The requester's word "urgent" is a claim to test against the evidence, never an input.

The package ranks by value only. The PM drives the priority — pain point A over pain point B — based on the factors and the evidence: the business value, the priority of other teams, and the company's North Star. Effort is the divisor in the priority score, but the PM never sizes effort, not even coarsely; only the builder sizes it, in the engineering assessment after the gate. The builder's effort informs the priority but does not override it: the PM weighs the effort and decides whether the order changes, and if it does, the change goes back to the customer for re-confirmation.

5: the order is explained factor by factor, each factor grounded in the evidence, and the package shows its *selection record*: what it considered, what it kept, what it cut, and why. The order is the customer's own order, confirmed by the factor check — or a proposed change carrying its evidence trace and a re-confirmation. (Zero cuts with reasons earns full marks; what fails is the absence of selection thinking, not the absence of cuts.) 3: an order exists; its factor reasoning, or its selection record, is thin. 1: no defensible ordering; everything is top priority.

**4. Measurable success.**

*Measures: whether success can be verified after the build — every metric carries a baseline (or honestly says unknown), a target, and a named telemetry signal that will measure it. **Floor: 3** — a median below 3 fails the package.*

5: every success metric has a baseline (from the evidence, or honestly marked *unknown*), a target, and a **named telemetry signal** that will measure it — a metric without a signal is a wish. 3: metrics are named; some lack baselines or signals. 1: vanity metrics, or success stated in terms nobody could ever measure.

**Risk-weighting (applies across all dimensions).** Every requirement in the package is tagged by cost-if-wrong: expensive or hard to reverse, versus cheap and reversible. Scrutiny concentrates where being wrong is expensive: direct traces, named owners, and Challenger attention are mandatory for the expensive ones; the cheap ones are spot-checked. Before a pass, every must-solve requirement also carries a **named accountable owner** on the business side — assigned at the gate if the evidence doesn't name one.

**Flags.** If the seats' scores on any dimension spread by 3 or more, that dimension is **flagged**: disagreement is evidence the package is ambiguous there. Flagged dimensions are named in the gate report and are the first thing any appeal reviews.

## The pass rule (full gate)

A package **passes** only if *all* of these hold:

1. **Pre-gate:** the Right Problem check passes (Step 0b).
2. **Total:** the four dimension medians sum to **≥ 15 of 20**.
3. **Floors:** every dimension median is **≥ 3**, and the two veto dimensions — **Problem clarity ≥ 4** and **Accuracy & traceability ≥ 4** — sit higher on purpose: a murky problem or untrue intent cannot be compensated by beautiful metrics.
4. **Challenger:** every objection in the challenge memo has been answered.
5. **Customer confirmation:** the customer confirms (below). A rejection returns the package **regardless of score**.

The fast lane has its own, deliberately lighter rule: problem declared in the fixed format, spot-check traces hold, customer confirms. Its passes are still recorded in a gate report — a light one.

## Customer confirmation — meaning, not math

The customer never sees scores. What they receive is a short confirmation view, generated from the package by template and readable in under three minutes (if it can't be, the package is too big — itself a signal):

- The problem restated in the customer's own words.
- The priority list, in plain language.
- Every **divergence note** — where the package reframes the customer's problem ("you described X; the package treats the problem as Y, because…") — in plain sight.
- Every **labeled inference**, phrased as a question: "We inferred this from what you said here and here — did we get it right?"
- The **behavioral sentence**: the customer states, in their own words, what they will *do* differently when this ships. It is recorded verbatim in the gate report and checked in Phase 2 and Phase 3 against the success sentence in the evidence — confirmation is a falsifiable commitment, not a signature on a document.

The customer answers one of three ways: **confirm**, **confirm-with-changes** (changes route back into the package; changed sections are re-confirmed, not re-scored from scratch), or **reject-back-to-discovery**. The full scoring detail lives one layer down, in the gate report, for the team and for appeals — and anywhere a score is shown, its dimension carries a one-line plain-language definition.

## Verdicts

- **PASS** — all pass conditions hold. The build is authorized against this package version.
- **REVISE** — total or a floor missed for a fixable reason, or the customer confirms-with-changes. A shortfall caused by material omissions belongs here: the evidence already holds what the document dropped, so the document is what gets fixed; the package is revised and re-gated.
- **RETURN TO DISCOVERY** — the customer rejects, *or* the Right Problem check mismatches, *or* Accuracy fails through invention (a fabricated or contradicted requirement, an inference dressed up as a stated fact). These are not document problems; the understanding is wrong, and no amount of rewriting fixes that. Back to the evidence — or to the customer.
- **ESCALATE** (fast lane only) — a spot check fails; the package goes to the full gate.

## Appeals

The drafting run may appeal a verdict on one ground only: that the panel misread the evidence — the appeal names the flagged dimension and the citation the panel missed. A requester may appeal their lane. An appeal reviews the flagged dimensions and the cited evidence only: a re-examination, not a negotiation. An appeal may overturn a verdict, but the original verdict, the appeal, and its reasoning are **all recorded in the gate report**. The standard itself is not edited mid-run, ever; lessons about the ruler go to the roadmap, not into the ruler while a package is being measured with it.

## What a run reports

Every gate run produces a **gate report**: package version, this standard's version, evidence version; the lane and how it was set; the pre-gate outcome; every seat's scores with justifications; the four medians and the total; flags; the challenge memo and its answers; the **traceability rate** (share of requirements traced to the evidence, counted mechanically, direct and inferred reported separately) and the coverage audit's list of material evidence items left unrepresented, if any; the customer confirmation outcome, including the behavioral sentence verbatim; the verdict; any appeal record; and **the gate's own elapsed time** — the loop measures itself, and a gate that gets slow becomes the bottleneck it exists to remove.

Headline numbers across runs: the first-pass **traceability rate**, the first-submission **customer confirmation rate**, the first-pass **problem mismatch rate**, and the **seat-divergence rate** — how often the panel's seats name different problems at the pre-gate, reported alongside the mismatch rate as a measure of the discovery stage's evidence. The standard's real-world validation lives downstream: whether high first-pass scores predict a light Phase 2 — few, small customer-raised changes — which is the hypothesis this project exists to test.

## What changed in v1.4

- A change to frozen evidence starts a fresh run, even after customer confirmation. The previous confirmation remains part of the old run (D-004).

## What changed in v1.3

- **Prioritization logic (Dimension 3) names its five factors.** It now scores the order on five factors checked against the frozen evidence — pain severity and frequency; reach, weighted by who it is; impact on the current outcome; cost of delay; confidence of the evidence — and the package shows the per-factor evidence alongside the order. The score stays a discussion aid, never a verdict.
- **The customer's order is the starting point.** The drafting run takes the customer's stated order, checks it factor by factor, and proposes a change only on an evidence-stated conflict, with re-confirmation — never silently. The requester's "urgent" is a claim to test against the evidence, never an input.
- **The package ranks by value only.** The PM drives the priority from the factors and the evidence; effort is the divisor, but the PM never sizes it — only the builder does, after the gate. The builder's effort informs the priority but does not override it.
- **Still four dimensions.** v1.3 updates Dimension 3 (Prioritization logic); it adds no fifth dimension. Floors, vetoes, and the pass rule are unchanged. Prior runs stay as history under v1.2; each run states the standard version it was scored under.

## What changed in v1.2

- **Six dimensions became four.** Completeness merged into Accuracy & traceability: accuracy now runs in both directions (nothing invented, nothing material dropped), and the two failure modes keep different verdicts — invention returns the package to discovery; a silent omission is a revise. Prioritization logic was slimmed around its selection record.
- **Business value is no longer a scored dimension.** The package still carries a short value statement for the pre-gate and the customer; ROI inflation moved to the Challenger's written brief. The reasoning, the gap accepted, and the signals that would bring the score back are recorded in the Decision log (D-001).
- **Pass bar recalibrated:** total ≥ 15 of 20 (was 22 of 30). Floors (every dimension ≥ 3) and both veto floors (≥ 4) are unchanged — the same strictness, a smaller machine.
- **The artifact has a new name: the customer intent package** (v1.0: intent package; v1.1: problem package). The name says whose intent it carries and covers all five contents — problem, value, priorities, requirements, success metrics — not only the first; the builder-facing names (the workflow diagram, the package template file) are aligned to it.
- **Added the evidence freeze:** discovery ends at a versioned freeze; drafting is a separate run outside the discovery stage, working only from the frozen evidence and the templates; evidence updates create new versions, never in-place edits; every run is cited by its three versions.
- **Triage repositioned:** the lane is classified at intake as the opening step of the discovery stage — a step inside the stage, not a stage before it.
- **The lane routes discovery, not only the checking:** cheap, mechanical collection runs for every request; the expensive steps that spend the customer's time (follow-me-home sessions, Q&A rounds) run only on the full gate and are skipped entirely on the fast lane.
- **Pre-gate disagreement, specified:** seats state problems in the same fixed slots as the package; seat divergence is sorted slot by slot — wording differences collapse, altitude differences go to the customer as a choice, and genuinely different problems produce a divergence memo and one discriminating question. The standard now also specifies what the customer receives in each case. Evidence is only ever added to, never reworded.
- **Roles defined; "package owner" retired.** Customer, requester, and drafting run are now defined once, up front, and used consistently. There is no human delivery lead before the build: the drafting run produces the package and answers for it at the gate, a problem mismatch the evidence cannot settle escalates to the customer by default, and the delivering side's engineers enter after the build, at the team build review. The reasoning and the gap accepted are recorded in the Decision log (D-002).

## What changed in v1.1

- The gate now judges a **problem package**; solution thinking is explicitly the builder's job, after the pass.
- Added **triage and lanes**: the system classifies blast radius from five plain intake questions; the requester never self-classifies.
- Added the **Right Problem pre-gate** with the mismatch memo and its three doors (revise / appeal / customer decides).
- **Problem clarity** is scored from four checkable parts and joins Accuracy as a **veto dimension** (floor 4).
- Traceability gained a second grade: **labeled inferences**, legitimate once confirmed; unattributed evidence gained rules instead of silent power.
- The deletion quota became a **selection record** — reasoning is scored, not cut count.
- Added the **Challenger** seat: a written case against every package, answered before any pass.
- Customer confirmation became **behavioral and layered**: a three-minute plain view for the customer; the math stays backstage; the behavior change is recorded and later checked.
- The gate now **reports its own elapsed time**.

## Decision log

*Append-only. Each entry records what was decided, why, the gap knowingly accepted, and the evidence that would change the decision. Entries are never edited after the fact — a reversed decision gets a new entry that names the one it replaces.*

### D-001 — Business value is not a scored dimension (v1.2, Nov 1, 2026)

**Decision:** The gate does not score business value. The package still states its value case in one short paragraph, tied to the cost of leaving the problem unsolved. That statement informs the pre-gate and the customer — it carries no score.

**Why:** Every check the dimension performed already lives somewhere stronger. Invented figures fail Accuracy. A vague value story fails Problem clarity (the cost of leaving it unsolved). Whether the prize is worth the work is decided at problem selection — the pre-gate names the *most valuable* problem in the evidence — and by the customer at confirmation. A 1–5 score on return-on-investment prose was the weakest of those three guards. Rule applied: delete boldly, add back only what reality proves necessary.

**The gap we accept, knowingly:** When the requester is a stand-in for the real sufferer — a proxy, or a sponsor pushing a favored project — a *stretched* value claim (real pain, inflated numbers) can pass. Accuracy passes it, because it traces to real evidence. Confirmation passes it, because the requester is confirming their own stretch. The Challenger may object, but an objection is not a failing grade. In the core case, where the requester *is* the sufferer, the customer is the guard and this cannot happen.

**Add it back if any one of these shows up in a real run** (the expected count is zero):

1. **The results don't match the promise.** In the experiment phase, the measured effect lands at less than half of what a passed package claimed — or the customer's recorded behavior change ("when this ships, I will…") simply never happens.
2. **A stand-in's stretch gets through.** A package from a proxy or sponsor requester passes carrying a value claim larger than anything the evidence itself puts a number on.
3. **The same warning keeps firing.** The Challenger raises value inflation in two or more gate reports — or a package comes back in review with the verdict "right thing, built well, not worth building."

### D-002 — No human delivery lead before the build (v1.2, Nov 2, 2026)

**Decision:** Before the build, the only human authority in the loop is the customer. The drafting run — an agent run, not a person — produces the customer intent package and answers for it at the gate. The pre-build roles an earlier draft carried ("package owner," "delivery lead") are removed; the delivering side's engineers first act after the build, at the team build review.

**Why:** The package is the customer's intent. Naming a delivering-side "owner" for it contradicts that claim and invites the producing side to treat the intent as theirs — up to revising the customer's problem statement, which the earlier wording allowed. The jobs the old role held are mechanical: answering an objection means citing the evidence or re-drafting; a mismatch the evidence cannot settle is escalated to the customer, who alone can settle what their problem means. None of it needs a human advocate, and an advocate is a hazard in its own right — the goal is intent that is true, not a package that passes.

**The gap we accept, knowingly:** No human is accountable for *operating* the loop before the build — noticing a run that stalls, a gate that quietly stops being run, evidence collection that has gone stale. This standard governs the measurement, not the running of the machine that takes it. In this project's simulation, the loop's builder is its operator; a production deployment would have to name an operator of its own.

**Add a human role back if:** a run stalls, double-runs, or is silently skipped and nobody notices because no person owned the loop's operation — or a real deployment cannot say, in one sentence, who is accountable for the gate being run at all.

### D-003 — Dimension 3 (Prioritization logic) names its five factors; the customer's order is the starting point; rank by value only (v1.3, Dec 3, 2026)

**Decision:** Dimension 3 (Prioritization logic) now names its five factors — pain severity and frequency; reach, weighted by who it is; impact on the current outcome; cost of delay; confidence of the evidence. The customer's order is the starting point: the agent checks it factor by factor against the frozen evidence and proposes a change only when the evidence itself states a dependency conflict, with re-confirmation, never silently. The package ranks by value only — the PM never sizes effort, not even coarsely; only the builder sizes effort, after the gate. The PM drives the priority (A over B) from the factors and the evidence, because the PM knows the business value, the priority of other teams, and the company's North Star; the builder's effort informs but does not override the PM's priority.

**Why:** Three decisions, Dec 3, 2026. (1) The customer knows the pain best, not the solution, and holds most of the evidence about the pain — so their order is the starting point, and the agent's job is to check it, not replace it. (2) The PM agent has only the frozen evidence, which contains no technical effort information — a coarse effort size from the PM would be a guess dressed as a number, and a "labelled rough" number still anchors. Only the builder, who reads the package and the codebase, can size effort. (3) Drafting and scoring must match: the panel scores the same five factors the drafting uses, so a smooth justification cannot pass a weak order. This is a major change to the reasoning model, so the Standard moves to v1.3 rather than leaving the new reasoning in the drafting prompt alone. Prior runs stay as history under v1.2; each run states the Standard version it was scored under.

**The gap we accept, knowingly:** The five-factor check is still a judgment, not a measurement — the factors are scored by a mind reading evidence, and two honest readers can weigh them differently. The builder's effort can change the order after the gate, which costs an extra re-confirmation. And scores under v1.3 are not directly comparable to scores under v1.2, because the panel scored a different Dimension 3 (Prioritization logic).

**Revisit if:** the five-factor scoring does not predict a light Phase 2 review (the downstream hypothesis is still unmeasured), or the value-only ranking repeatedly misleads the customer about what is actually buildable in the time available.

### D-004 — Restart the workflow when frozen evidence changes (v1.4, Dec 3, 2026)

**Decision:** Preserve the old evidence and run records. Start a new run from intake and discovery for the new evidence version, and obtain fresh confirmation before handing off any build work under the new version.

**Why:** The customer approved a package grounded in a specific evidence version. Changed evidence can affect the lane, the problem, the priorities, or what qualifies as done. A fresh run rechecks those decisions and keeps both versions traceable.

**Verification:** T-18 in the test plan covers an evidence change after approval. The case is untested.
