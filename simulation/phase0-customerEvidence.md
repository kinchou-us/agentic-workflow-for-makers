# Customer Evidence — Outline (Phase 0, draft v1)

**SIMULATED EVIDENCE.** The artifacts below are fictional, written for this project from the customer persona (`phase0-customerPersona.md`) and the Phase 0 research. They are the raw inputs the loop's builder agents will receive — and the ground truth for the gate's two tests: the AI panel checks the customer intent package against them (evidence test), and they are what Marcus's gate confirmation is measured against, since his own words live in Artifact 1A (meaning test). If a requirement in the package cannot be traced to something in these artifacts, it fails the accuracy dimension. That is by design.

## The incident at a glance (compact — the full telling tops Artifact 1A)

Meridian Lane's warehouse holds two different money numbers — **gross bookings** (deals signed; Sales' number) and **recognized revenue** (money earned and reportable; Finance's number) — both labeled simply "Revenue," with no agreed definition or owner. In September the dashboard's blended tile read $4.28M against Finance's $4.11M close, and the CFO corrected Marcus live in the exec review for the second time in a quarter. He now rebuilds the numbers himself every Monday (~2 hours), and other leaders route around the dashboard through him. The AI pilot repeated the same trap at quarter scale ($13.9M bookings vs. $12.6M recognized) and was paused; an unannounced CRM field rename later broke pipeline coverage silently for ~26 hours. Root cause: no agreed, owned definitions, and no monitoring that speaks before an executive does.

## Artifact 1 — Discovery conversations (to be written in full)

**Artifact 1A — Customer discovery interview with Marcus Bell, VP of Revenue Operations** (~30 minutes, the customer's voice). Beats it must contain:

1. The executive-review incident from his side: presenting a number, being told it is wrong, twice in a quarter — what that did to his confidence in front of leadership.
2. The Monday spreadsheet: why he built it, what it costs him every week, who else quietly asks him for numbers now.
3. What he actually runs on: the handful of metrics his decisions depend on, and what "a number I can defend" means to him.
4. The AI pilot demo from the customer's seat: the assistant answered confidently, with a revenue definition Finance does not use — and his sentence about what that did to his willingness to trust the next AI answer.
5. His ask, unprompted and in his own priority order: definitions he can rely on, a dashboard he can come back to, warning when a number breaks *before* he presents it.
6. His success sentence, in his words: what it would take for him to close the spreadsheet.
7. At least one out-of-scope ask (a pet report, a vanity metric) — the package must learn to exclude; the panel checks non-goals too.

**Artifact 1B — Builder-lead context briefing with Dana Whitfield, Head of Data & Analytics** (~20 minutes, the delivering team's voice). Beats it must contain:

1. The ticket stream: "your number doesn't match mine" — volume, tone, and how long issues live before anyone notices (detection lag: stakeholders find problems first, hours to days late).
2. A recent break, walked through end to end: what failed (a pipeline/ingestion fault), when it actually broke vs. when anyone knew, who found it.
3. The definition fights she referees: revenue (bookings vs. recognized), "active customer" — two teams, two definitions, both defensible, no owner, no tie-breaker.
4. The AI pilot post-mortem, technical side: how the assistant picked the wrong definition, why nothing caught it, what "come back when the data is ready" concretely requires.
5. Constraints, stated by her: team of 7, no new hires, stack stays, weeks not quarters.
6. Her operational needs: a trust view her team can open before the business calls, and alerts that reach her team before Marcus.
7. Her goal sentence: "Marcus closes the spreadsheet."

## Artifact 2 — Message thread (Slack-style, to be written in full)
A channel thread across ~3 days, voices: Dana, two of her analysts, Marcus, a sales leader, a data engineer. Beats it must contain:

1. A stakeholder posting a screenshot: "dashboard says X, my sheet says Y — which is right?" (stakeholder finds it first, again).
2. The scramble: analyst checking freshness, engineer finding an upstream change nobody announced (schema/source change), timestamps that reveal the break is ~a day old.
3. Marcus, dry: "this is why I keep the spreadsheet."
4. A second, smaller thread: the AI assistant (from the pilot, still in a test channel) answering a question with the wrong revenue definition — confident, well-formatted, wrong.
5. Dana closing with what she wishes existed: "I need to know before he does."

## Artifact 3 — Customer requests: sample request tickets (to be written as its own file, `phase0-customerRequests.md`)
A small set (6–8) of request tickets in the customers' own words, matching the discovery-mechanics note in the README (raw inputs include the customer's request channels — tickets and messages — not just interviews). Beats: two "numbers don't match" tickets at different severities, one request that is really a definition question in disguise, one urgent pre-board-meeting request from Marcus's team, one request that duplicates an existing metric under a new name, one out-of-scope request. Tickets give the builder agents a third input type — and give the panel more traceability surface, because real requirements hide in tickets.

## Traceability map (built when the artifacts are written)
A table linking every load-bearing fact in the artifacts to (a) the persona element it expresses and (b) the research pattern it reflects. This map is what makes the panel's accuracy scoring auditable rather than vibes.

## Status
- Persona: draft v1 written Oct 30, 2026 — awaiting review.
- This outline: draft v1, Oct 30, 2026.
- Full artifacts: WRITTEN and APPROVED Nov 2, 2026 — frozen as evidence set v1 — `phase0-customerInterview.md` (Artifact 1A), `phase0-builderBriefing.md` (Artifact 1B), `phase0-messageThread.md` (Artifact 2), `phase0-customerRequests.md` (Artifact 3). Traceability map: deferred under the demo build plan (Nov 2, 2026) — the first gate run's coverage audit does that job.
