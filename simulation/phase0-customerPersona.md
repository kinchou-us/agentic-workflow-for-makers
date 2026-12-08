# Simulated Customer — Persona (Phase 0, draft v1)

**SIMULATED CUSTOMER.** Every person, company, and event below is fictional, created for this project. The *patterns* are grounded in the Phase 0 research (`docs/research/phase0-problemSpace.md`); each pain is tagged with the research pattern it reflects. Nothing here is a real customer or a real engagement.

## The company
**Meridian Lane** — a fictional mid-size B2B software company (~650 employees) selling operations software. Data lives in a cloud warehouse; business teams consume it through a BI dashboard suite. The data team is small and respected but overwhelmed.

## The builder lead: Dana Whitfield, Head of Data & Analytics

Dana is **not** the customer. She leads the delivering team — in this simulation, her team is the **AI product engineering team** — and she is accountable for what the customer receives. Her organization operates the loop, but no one on her side holds a job inside the gate: the agents run discovery, drafting, and the IntentGate gate, and nobody on the delivering side answers its challenges or rules on its appeals. Her team's hands-on work begins at the build — directing the AI builder, reviewing its output, and running the experiment.

- Leads a team of 7: data engineers, analytics engineers, analysts.
- Competent, direct, tired. Her calendar is incident-shaped: the week reorganizes itself around whichever number broke.
- Her private fear, which the discovery interview must surface: *"My team doesn't find our data problems. Our business partners find them for us — in front of executives."* (Research pattern: stakeholders identify data issues first, all or most of the time — 74% in the 2023 Wakefield/Monte Carlo survey; no newer re-run exists.)
- She does not want a platform rebuild. She wants the bleeding to stop on the ~10 metrics the business actually runs on.

## Roles & request flow (who is who when a product request comes in)

Requests flow like this: the customer raises a need → it lands with **Dana's team** (the AI product engineering team) → the governed loop runs on it — agent-run discovery, the IntentGate gate, the AI build, the team's review of what was built, the experiment → the customer judges the result by whether he trusts and uses it.

| Person | Role | In the old way | In the loop this project demonstrates |
|---|---|---|---|
| **Marcus Bell**, VP of Revenue Operations | **The customer.** He requests the data products, consumes them, and judges them | Works around the data team: escalates when numbers are wrong, trusts his own spreadsheet instead | His need is the loop's input. An AI persona pre-scores in his voice on the panel; Marcus himself confirms the intent after scoring. His Phase 2 review comments are the thermometer — every change he requests gets counted. Success is his sentence: he closes the spreadsheet |
| **Dana Whitfield**, Head of Data & Analytics | **The builder lead.** Her team is the AI product engineering team | Product owner *and* team manager in one person: translates customer pain into requirements, hands them to engineers, waits weeks, firefights in between | Leads the organization that operates the loop end to end — the agents run discovery and the gate, while her side directs the AI builder, reviews its output, ships, and reads the experiment data. She holds no role inside the gate and rules on no appeals |
| **Dana's team of 7** (data engineers, analytics engineers, analysts) | **The product engineers** | Implement requirements over weeks while firefighting incidents on the side | Merged product-engineers: their hands-on work starts at the build — direct and review the AI builder's output, own the metric definitions, operate what ships |
| **The AI builder + agents** (the project's engine) | The team's instrument | Did not exist | Draft the customer intent package, answer for it at the gate, build, instrument with telemetry, and iterate from experiment data |

The correction this table encodes: the customer is the one who *receives and judges* the product — Marcus and his fellow business requesters. Dana's team *delivers* it. In the old way her team was split into a translating product owner and implementing engineers; in the loop, her team is one AI product engineering team, and the handoff that used to eat the weeks is gone.

## The two fronts (the problem has an old face and a new face)

**Front 1 — the trust collapse (old face).**
Marcus Bell, VP of Revenue Operations, caught the revenue dashboard being wrong in an executive review — twice in one quarter. He now keeps a private spreadsheet, built by hand every Monday, and his team treats it as the truth. Other leaders have started asking Marcus for numbers instead of opening the dashboard. Dana's team fields a steady stream of "your number doesn't match mine" tickets, and detection is slow: problems surface hours to days after the data breaks, usually via a stakeholder, not a monitor. (Research patterns: slow detection — 70% take 4+ hours to detect in the 2024 Wakefield survey; incident causes dominated by pipeline faults and ingestion issues; firefighting consumes the team's week.)

**Front 2 — the stalled AI pilot (new face).**
Meridian Lane piloted an "ask your data" AI assistant for sales leadership. In a demo, it answered a revenue question confidently — using a *different definition of revenue* than Finance uses (gross bookings vs. recognized revenue; two teams, two definitions, both in the warehouse). Leadership paused the pilot on the spot and said the words Dana keeps repeating: *"Come back when the data is ready."* (Research patterns: Gartner, Feb 2025 — organizations will abandon 60% of AI projects unsupported by AI-ready data; agents without consistent metric definitions produce confident, wrong answers; 67% of data leaders in one 2025 survey failed to move half their GenAI pilots to production, data readiness the most-cited obstacle.)

## What success looks like (the needs the delivered product must satisfy — discovery must earn these)

Marcus's asks as the customer (items 1, 4, and the trust he needs to come back) and Dana's operational needs as the builder lead (items 2, 3 — her team is also a user of what it ships):
1. **One agreed definition** for each of the top business metrics, owned by a named person, visible where the metric is shown.
2. **A trust view she can open before the business does**: for each top metric — is it fresh, did its checks pass, did anything change upstream, and what is its current trust status.
3. **Alerts that reach her team before Marcus** — the data team learns about a break first, for once.
4. **A path to restart the AI pilot** on governed metrics only: the assistant may only answer from metrics whose definitions are agreed and whose quality is currently passing.
5. Explicitly *not* in scope for her: a company-wide data platform program, new headcount, replacing the BI tool.

## Constraints the build must respect
- Team of 7, no new hires; any solution must be operable by the team that exists.
- Existing stack stays (warehouse + BI); the product must sit on top of it.
- Leadership patience is measured in weeks, not quarters — a visible win fast, or Front 1 hardens into permanent spreadsheet culture and Front 2 gets cancelled outright.
- Success, in Dana's words: *"Marcus closes the spreadsheet."* Secondary success: the AI pilot restarts, on governed metrics, and its answers can be trusted because the definitions underneath them are.

## How this persona gets used
- The customer evidence (see `phase0-customerEvidence.md`) is written in these people's voices, from these facts: a discovery interview with Marcus (the customer), a context briefing from Dana (the builder lead), and a message thread across both worlds.
- On the scoring panel, an AI customer persona pre-scores in Marcus's voice (does the package sound like *his* problem, in *his* priority order) — a signal only. Marcus himself holds no seat on the panel: after scoring, at the **customer confirmation**, he confirms the intent or rejects it back to discovery. He does not grade the package — grading and confirming are different acts. A package needs both the AI panel's passing score and his confirmation before any code is written.
- In Phase 2, Marcus is the thermometer: his review produces the change requests we count.

---
*Terminology legend: this project uses **customer** for the role many product-engineering models call the "client" — the party whose problem the loop solves and who judges the result. Here the customer is internal (a leader inside the company), not an external buyer of the company's product.*
