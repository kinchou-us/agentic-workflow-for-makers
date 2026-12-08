# Customer Intent Package — Meridian Lane Revenue Reporting

- **Package version:** 1
- **Standard:** IntentGate v1.2
- **Evidence:** customer evidence set v1 (frozen; approved Nov 2, 2026) — Artifact 1A (discovery interview, Marcus Bell), Artifact 1B (builder-lead briefing, Dana Whitfield), Artifact 2 (#revops-data message thread), Artifact 3 (customer request tickets), plus the simulated-customer persona as context.
- **Originating request:** REQ-1024 — "Dashboard revenue doesn't match Finance's close" (Marcus Bell, filed Wednesday, September 30, 2026). The whole evidence set v1 is the discovery for this request.
- **Lane: full gate.** Classified at intake from the evidence: this request changes how shared metrics are *defined and calculated* for others (the same "Revenue" name carries two different calculations), the numbers are used company-wide (executive review, board pack, sales leadership), leadership sees them when they are wrong, and an AI assistant feeds off the same metrics. Any one of those routes a request to the full gate under the standard; all four are present.

*This package states intent only — the problem, the value, the priorities, the requirements, and how success will be measured. It contains no solution design; that belongs to the builder, after the gate.*

---

## 1. Problem declaration

- **Named sufferer:** Marcus Bell, VP of Revenue Operations — the person who presents Meridian Lane's key numbers to leadership and is accountable for them in the room. His team, and the leaders who now route around the official dashboards through him, suffer secondarily.
- **Painful moment:** Standing in an executive review or board setting presenting a figure that turns out to be wrong — and learning it live, from the CFO, in front of the leadership team. In September he presented the dashboard's September revenue tile of $4.28M; Finance's recognized close was $4.11M, because the tile had pulled gross bookings into "revenue." It was the second live correction in one quarter (in July, a regional revenue view had double-counted a channel partner). The same moment recurs in smaller form whenever a number breaks silently: in October the dashboard undercounted pipeline coverage for ~26 hours before a business user's spreadsheet caught it.
- **Underlying cause:** The metrics the business runs on carry no single agreed, named-owned definition — "revenue" names two different calculations in the same warehouse (gross bookings for Sales, recognized revenue for Finance), and "active customer" carries three — and nothing shows a number's health or speaks when a number breaks. Figures are displayed with the same confidence whether the data landed an hour or three days ago, and breaks are discovered by business users, hours to days late, usually in public.
- **Cost of leaving it unsolved:** Marcus spends about two hours every Monday rebuilding the key numbers by hand — five months running — and his spreadsheet has become the unofficial system of record: his team treats it as the truth, the VP of Sales asks him for numbers before board prep, and the COO's office has asked twice. Dana's team of seven fields fifteen to twenty "your number doesn't match mine" tickets a month and drops planned work to answer them. Decisions run on wrong or partial data during the windows before anyone notices (~26 hours in October; ~40 hours in August, when five-eighths of the business was missing). The AI assistant pilot stays paused, and on the builder lead's evidence it will be cancelled outright rather than restarted if no visible win lands within weeks. Marcus's own statement of the professional cost: "My job is to stand in front of leadership and defend the number. If I can't defend it, I'm just a guy reading a screen out loud."

**Citations, by slot:**

- *Sufferer* — Marcus Bell, Artifact 1A: "I'm a VP of Revenue Operations running a manual reporting service out of a spreadsheet, two hours a week, because the official one burned me twice."
- *Painful moment* — Marcus Bell, Artifact 3 (REQ-1024): "Presented the September revenue tile ($4.28M) in the exec review. Finance's recognized close is $4.11M… This is the second time this quarter I've been corrected live in that room." Also Marcus Bell, Artifact 1A: "A hundred and seventy thousand dollars of difference, and I found out live, in the room, again."
- *Underlying cause* — Dana Whitfield, Artifact 1B: "Both are legitimate concepts! The sin isn't either definition; it's that both live in the warehouse under the same name." And: "'active customer'… Three definitions, all defensible, zero owners, and no tie-breaker." Marcus Bell, Artifact 1A: "both of them are in the warehouse wearing the same name tag."
- *Cost* — Marcus Bell, Artifact 1A (two hours every Monday, five months; Rachel and the COO's office rerouting); Dana Whitfield, Artifact 1B (fifteen to twenty tickets a month; the August break "roughly forty hours old" when found); Priya Nair, Artifact 2 ("~26 hours to detection… and detection was still a human with a spreadsheet").

## 2. Priorities

Must-solve requirements, in the customer's own order (Artifact 1A: "Don't let anybody swap the order on that"), with the one deadline-bound item placed by its date:

1. **R1 — One agreed definition per top metric, with a named owner, visible where the number appears.** First because every other need stands on it: a health signal or an alert about a number whose meaning is contested only spreads the argument faster.
2. **R2 — A number's health visible next to the number** — freshness, check results, upstream changes, overall status — readable at a glance before presenting.
3. **R3 — Warning at the time of the break**, reaching Marcus and Dana's team before any meeting does. Marcus ranks this "the one I care about most" of the three; it is third only because it depends on R1's definitions and R2's checks to mean anything.
4. **R4 — Board-pack certainty** (REQ-1044): the near-term proving instance of R2 and R3, pulled forward by its deadline — the board pack freezes Friday at 9:00 AM, and its four figures are the same four metrics Marcus rebuilds by hand.
5. **R5 — AI pilot restart, on governed metrics only.** Explicitly last in the customer's order: "only after those." It is gated on R1 (agreed definitions) and on checks currently passing.

**Explicitly deferred, with reasons:**

- **Per-rep leaderboard** (REQ-1022) — deferred by the filer himself: Marcus files it at Low priority and writes "the trust issues in REQ-1024 come first, and I'll say so myself before anyone else does." In the interview he calls it a wish, not a need.
- **Deal-slip forecast** (interview) — deferred: Marcus labels it a wish ("would be worth real money"), the evidence contains nothing about forecast definitions or data, and it would stand on pipeline data that R1 has not yet made trustworthy.
- **"Pipeline Health Score"** (REQ-1029) — not accepted as a new metric at this time; see the selection record. Adding a second name for a number the company already argues about would recreate the core problem.

**Non-goals:**

- A company-wide data platform program (Dana Whitfield, Artifact 1B and persona: "I don't need a platform program").
- Replacing the BI tool, or moving off the existing warehouse (constraints, §3).
- New headcount.
- Any AI answering from metrics that are not governed under R1 — the pilot's old warehouse-wide reach does not come back.

## 3. Constraints

Stated constraints honored, all from the evidence:

- **Team of seven, no new hires** — Dana Whitfield, Artifact 1B: "Team of seven — data engineers, analytics engineers, analysts — and no new hires coming." Whatever satisfies these requirements must be operable by the team that exists.
- **The existing stack stays** — Artifact 1B: "The warehouse and the BI tool stay; anything we build sits on top of them."
- **Weeks, not quarters** — Artifact 1B: "leadership's patience is measured in weeks, not quarters"; a visible win must land before the manual spreadsheet hardens into permanent practice and the paused AI pilot is cancelled instead of restarted.
- **Scope is the handful of metrics the business actually runs on** — Marcus Bell, Artifact 1A: "one per metric, for the handful of metrics the business actually runs on." The evidence names the first four, identically, in two places: recognized revenue, new bookings, pipeline coverage, active customers (Marcus's Monday rebuild, Artifact 1A; the board pack, Artifact 3, REQ-1044).

*Constraint check (per the template): no line above prescribes a build. "The warehouse stays" is a boundary the evidence sets — intent, not a solution.*

## 4. Requirements

Pain and need language only. Every requirement traces directly to named evidence; there are no inferred requirements in this package (the one inference the drafting run drew is labeled in §8, not hidden in a requirement).

| ID | Requirement (pain / need, not solution) | Trace: person + artifact + words | Grade | Cost-if-wrong | Named accountable owner (business side) |
|----|------------------------------------------|----------------------------------|-------|---------------|------------------------------------------|
| R1 | Each of the top metrics the business runs on — at minimum recognized revenue, new bookings, pipeline coverage, and active customers — has exactly one agreed definition, so that no two figures carrying the same metric name can disagree; a named person owns each definition; and the definition is visible wherever the number appears, so nobody presenting the number has to guess which meaning it carries. | Marcus Bell, Artifact 1A: "one definition. When I say 'revenue,' there is exactly one thing it means in this company, somebody named owns that meaning, and the definition is written where I can see it… right there next to the number." Dana Whitfield, Artifact 1B: "both live in the warehouse under the same name"; on active customer, "zero owners, and no tie-breaker." Priya Shah, Artifact 3 (REQ-1033): "it's labeled just 'Revenue,' which caused the September exec review problem." | direct | expensive-irreversible — a wrong or contested definition propagates to every consumer of the number, including the AI assistant; company-wide agreement, once set wrong, is hard to walk back. | Marcus Bell, VP of Revenue Operations. (Per-metric definition owners are named as part of satisfying this requirement — the evidence records Finance as the authority for recognized revenue but names no individual; see the note below the table.) |
| R2 | When a person looks at a top metric before relying on or presenting it, they can see that number's current health next to the number itself — whether it is fresh, whether its checks passed, whether anything changed upstream, and its overall status — instead of a bare figure shown with total confidence whether the data landed an hour ago or three days ago. | Marcus Bell, Artifact 1A: "I want to see the number's health next to the number. Is it fresh? Did it change upstream? Did anything break? Today the dashboard shows me a figure with total confidence whether the data landed an hour ago or three days ago." Dana Whitfield, Artifact 1B: "a trust view we can open before the business calls — for each of the top metrics: is it fresh, did its checks pass, did anything change upstream, what's its current status." | direct | expensive-irreversible — this signal is the mechanism by which trust is rebuilt; a health signal that reads "healthy" on a broken number repeats the September injury in a new form, and trust lost a third time is not recoverable on this evidence's timeline. | Marcus Bell, VP of Revenue Operations |
| R3 | When a top metric's data breaks or changes unexpectedly, Marcus and Dana's team learn of it from the system at the time it happens — while the story can still be fixed — and never first from a business user in a meeting, or hours to days later. | Marcus Bell, Artifact 1A: "I want to know before the meeting, not in it. If a number goes bad on Tuesday, I want a flag on Tuesday… Finding out from the CFO in front of the CEO is the failure." Dana Whitfield, Artifact 1B: "alerts that reach my team before Marcus — the break should page us when the check fails, not when a VP gets embarrassed." Dana Whitfield, Artifact 2: "I need to know before he does. That's the whole requirement." | direct | cheap-reversible — if warning timing or recipients are misjudged, they can be adjusted without rebuilding anything; the cost of a tuning miss is a noisy or quiet week, not a wrong company-wide definition. | Marcus Bell, VP of Revenue Operations |
| R4 | Before a board pack freezes, the person assembling it can obtain the final figures for the four board metrics — recognized revenue, new bookings, pipeline coverage, active customers — together, each with a clear yes or no on whether it has been checked and is current, so that no figure changes after the freeze without the assembling team knowing before the freeze. | Alicia Gomez, Artifact 3 (REQ-1044): "The board pack freezes Friday at 9:00 AM. I need the final October figures — recognized revenue, new bookings, pipeline coverage, active customers — in one place, with a yes/no from the data team that each one is checked and current. Last quarter I assembled this from three dashboards and a spreadsheet and two of the four numbers changed after the freeze." | direct | cheap-reversible — the pack assembly is a recurring process that can be corrected pack by pack; its inputs ride on R1 and R2, whose costs are carried there. | Alicia Gomez, Revenue Operations Manager (Marcus Bell's team) |
| R5 | The AI assistant may answer a question only from metrics whose definitions are agreed under R1 and whose checks are currently passing, and when it answers it states which definition it used; until a metric meets both conditions, the assistant does not answer from it. Sequenced last, after R1–R3. | Marcus Bell, Artifact 1A: "restart the AI pilot, but on governed metrics only — it may answer from metrics whose definitions are agreed and currently passing checks, and it has to say which definition it's using when it answers. It does not get to roam the whole warehouse again." Dana Whitfield, Artifact 1B: "agreed definitions, owned by named people, quality checks passing on the metrics it's allowed to touch, and the assistant able to say which definition it used. That's the bar." | direct | expensive-irreversible — a restart scoped too loosely repeats the public failure at machine speed; on the builder lead's evidence, the pilot's next failure is cancellation, not another pause. | Marcus Bell, VP of Revenue Operations |

*Note on owners (per the template's rule): every must-solve requirement above carries a named business-side owner. For R1, the accountable owner is Marcus Bell; the per-metric definition owners are part of what R1 itself must produce — the frozen evidence names Finance as the authority behind recognized revenue (the CFO who corrected the September figure is not named in the evidence), so no individual definition owner is invented here. Assigning those names is a gate-time act, recorded in the gate report.*

*Note on scope inside R1: the West region's "active customers" discrepancy (Daniel Reyes, Artifact 3, REQ-1035 — the dashboard says 412, his team's count is 388, and his reps' targets are set off the tile) is an instance of this requirement, not a separate one: "active customer" is named in R1's first set precisely because the evidence shows three competing definitions for it (Artifact 1B). Reyes's question — "which count is real?" — is answered by the agreed definition, not by a one-off recount.*

## 5. Value statement (not scored — Decision log, D-001)

The prize is that the numbers the company runs on become numbers its leaders can defend. Concretely, from the evidence: a VP of Revenue Operations stops spending about two hours every Monday rebuilding four figures by hand, and the leaders who currently route around the official dashboards through his spreadsheet come back to them; a seven-person data team stops losing its weeks to fifteen to twenty "your number doesn't match mine" tickets a month; breaks in top metrics are caught when they happen instead of after ~26 to ~40 hours of decisions made on wrong or partial data — the window in which a ~$170,000 discrepancy reached an executive review undetected; and the paused AI assistant earns a governed path back, which on the builder lead's evidence is the difference between a restart and an outright cancellation.

- **What in the evidence supports it:** Marcus Bell, Artifact 1A (two hours a week, five months; the spreadsheet as the team's truth; Rachel Kim and the COO's office rerouting); Dana Whitfield, Artifact 1B (fifteen to twenty tickets a month; the August break "roughly forty hours old"; "the AI pilot gets cancelled outright instead of paused"); Priya Nair, Artifact 2 ("~26 hours to detection, ~27 more to full correction").
- **Assumptions, named as assumptions:** (1) The four metrics named in §3 are the right initial "handful" — supported, not merely assumed: the same four appear in Marcus's rebuild (Artifact 1A) and in the board pack (REQ-1044). (2) Visibly earned trust will change behavior — that Marcus will stop hand-checking once the numbers have been "right, and visibly right, long enough" is his own stated condition (Artifact 1A), tested at confirmation and in Phases 2–3, not taken on faith here. (3) No figure is claimed for the cost of decisions made on wrong data during undetected-break windows, because the evidence contains none — the exposure is stated, not priced.

## 6. Measurable success

| Metric | Baseline (from evidence, or honestly *unknown*) | Target | Named telemetry signal that will measure it |
|--------|--------------------------------------------------|--------|--------------------------------------------------------------|
| M1 — Manual rebuild burden: the customer's hand-rebuilding of the four key numbers | ~2 hours every Monday, five months running (Marcus Bell, Artifact 1A) | Zero — Marcus closes the spreadsheet, on his own stated condition: the dashboard "right, and visibly right, long enough that checking it by hand feels like a waste of my Monday" (Artifact 1A) | The behavioral sentence recorded at customer confirmation, re-checked in the Phase 2 and Phase 3 reviews (per the standard); corroborated by board-prep practice — at baseline, the VP of Sales uses Marcus's sheet as the cross-check (Rachel Kim, Artifact 2) |
| M2 — Who detects a break in a top metric first | Business users, late: ~26 hours to detection in October, found by Rachel Kim's spreadsheet (Artifact 2); ~40 hours in August, found by a sales ops manager (Artifact 1B). Dana Whitfield, Artifact 1B: "in most of these tickets, the stakeholder found the problem before we did" | In every incident touching a top metric, the data team is alerted before any business user reports it — Dana Whitfield, Artifact 2: "I need to know before he does" | Timestamps compared per incident: the check/alert log's first alert time vs. the request tracker's first ticket time for the same break |
| M3 — "Your number doesn't match mine" ticket volume | 15–20 per month (Dana Whitfield, Artifact 1B) | Sustained at or below 10 per month (a working target set against the evidence baseline) | Monthly count of matching tickets in the request tracker, by the tracker's own categories |
| M4 — Definition coverage of the top metrics | Zero of the named top metrics have a single agreed definition with a named owner: "revenue" carries two same-named definitions, "active customer" carries three (Artifacts 1A, 1B) | All four named metrics (recognized revenue, new bookings, pipeline coverage, active customers) carry one agreed definition, a named owner, and the definition visible where the number appears | Presence of the agreed definition and its named owner displayed alongside each of the four figures, audited against the R1 record |
| M5 — Board-pack stability at freeze | Last quarter, two of the four board figures changed after the pack froze (Alicia Gomez, Artifact 3, REQ-1044) | Zero figures change after a board pack freeze without the assembling team having been notified before the freeze | The board pack freeze record compared with post-freeze figure revisions for the same pack |
| M6 — AI assistant answer discipline (active only once R5 begins) | Pilot paused after answering a revenue question with gross bookings ($13.9M against Finance's $12.6M recognized, Artifact 1A); the same trap recurred in its test channel in October ($3.31M bookings against $2.94M recognized, Artifact 2), after which it was muted there | Every assistant answer uses only a metric governed under R1 whose checks are currently passing, and states the definition it used — 100% of answers, no exceptions by confidence | The assistant's answer log, sampled against the governed-metric list and each metric's check status at the time of the answer |

## 7. Selection record

Everything the evidence offered, and what this package did with it:

| # | Candidate (source) | Decision | Why |
|---|--------------------|----------|-----|
| 1 | One agreed definition per top metric, named owner, definition visible at the number (Marcus Bell, Artifact 1A, his ask #1; Dana Whitfield, Artifact 1B) | **Kept — R1, first priority** | The customer's first ask, in his order; the underlying cause of both executive-review incidents and of the AI pilot's failure |
| 2 | A number's health visible next to the number (Artifact 1A, ask #2; Artifact 1B, the builder lead's trust-view need) | **Kept — R2** | The customer's second ask; also the builder lead's stated operational need — the same need from both sides of the counter |
| 3 | Warning at break time, to Marcus and to the data team (Artifact 1A, ask #3; Artifact 1B; Artifact 2) | **Kept — R3** | The customer's third ask and the builder lead's closing line: "I need to know before he does" |
| 4 | Board-pack figures together, each certified checked-and-current before the Friday freeze (Alicia Gomez, Artifact 3, REQ-1044, Priority: Highest) | **Kept — R4** | A Highest-priority, deadline-bound need from the customer's own team; the nearest-term instance of R2 and R3 |
| 5 | AI pilot restart on governed metrics only, stating the definition used (Artifact 1A, ask #4; Artifact 1B, "the bar") | **Kept — R5, sequenced last** | The customer places it fourth and conditions it on the first three; leadership's stated bar for unpausing matches his conditions |
| 6 | West region active-customer gap — 412 vs. 388, targets set off the tile (Daniel Reyes, Artifact 3, REQ-1035) | **Kept inside R1's scope — not a standalone requirement** | The gap is an instance of the definition problem ("active customer" has three definitions in the evidence), not a separate need; a one-off recount would leave the next region to file the same ticket. Recorded in the note under §4 so it is visibly carried, not dropped |
| 7 | Add a second "real revenue" column beside the current one (Priya Shah, Artifact 3, REQ-1033) | **Cut as stated; underlying need kept in R1** | As filed, it asks for a display change — a solution, not an intent. The need underneath it (nobody should be able to quote bookings as "revenue"; the shared name is itself the hazard) is exactly R1: one name, one definition, visible where the number appears. Showing two rival figures side by side would institutionalize the ambiguity instead of ending it |
| 8 | A new "Pipeline Health Score" metric (Rachel Kim, Artifact 3, REQ-1029) | **Cut for now — revisit after R1** | The evidence itself flags it as a suspected duplicate of pipeline coverage under a new name (Artifact 3's own note); minting a second name for a contested number recreates the core problem. The filer offered to define it with whoever owns metrics — that conversation belongs after R1 fixes the coverage definition |
| 9 | Per-rep leaderboard for team leads (Marcus Bell, Artifact 3, REQ-1022; Artifact 1A) | **Deferred** | The filer deprioritizes it himself in both places: "the trust issues in REQ-1024 come first" (REQ-1022); "those are wishes. The definitions and the warnings are the needs" (Artifact 1A) |
| 10 | A forecast of which deals will slip before quarter-end (Marcus Bell, Artifact 1A) | **Deferred** | A stated wish, not a need; the evidence holds nothing on forecast definitions or data, and any forecast stands on pipeline data R1 has not yet made trustworthy |
| 11 | One-off export: Q3 bookings by segment, CSV (Alicia Gomez, Artifact 3, REQ-1017) | **Excluded — already satisfied** | The ticket is Closed in the evidence, and the filer states it is one-time and non-recurring: "Doesn't need a dashboard, doesn't need to recur" |
| 12 | A check that fails loudly when an unrecognized stage value appears (Dana Whitfield's direction, Artifact 2) | **Not carried as a requirement — already in place in the evidence** | Priya Nair, Artifact 2, Day 3: the check "is live (it would have paged us at 4:41 PM Monday, one minute after the rename)." The standing need behind it — unexpected upstream change must surface — is carried by R2 and R3 |
| 13 | Company-wide platform program; BI tool replacement; new headcount (persona; Artifact 1B constraints) | **Excluded — non-goals** | Explicitly disclaimed by the builder lead and barred by the stated constraints (§3) |

## 8. Divergence notes and labeled inferences (for the confirmation view)

**Divergence notes** — where this package treats a request differently from how it was filed:

- **REQ-1033 (Priya Shah, Finance Manager).** You filed this as a dashboard change — a second "real revenue" column next to the current one. The package treats it as the definition problem itself: one name carrying one agreed meaning, with the definition visible where the number appears (R1). Reason: the harm you named — people quoting the wrong figure because the tile is labeled just "Revenue" — is caused by the shared name, and displaying both figures side by side would keep the ambiguity permanently.
- **REQ-1035 and REQ-1044 (Daniel Reyes; Alicia Gomez).** You each filed a specific, immediate problem. The package carries both — Reyes's inside the definition requirement (R1) and Gomez's as its own requirement (R4) — rather than as standalone fixes, because the evidence shows each is one instance of the same underlying problem the customer named. Neither is dropped; where each one lives is recorded in §7.

**Labeled inferences** — connections the drafting run drew, phrased for the customer's ruling (none of them is load-bearing for any requirement; every requirement above traces directly):

- *Inference 1.* The package treats the yes/no Alicia Gomez needs for each board figure (REQ-1044) as the same health signal Marcus needs to see next to a number before he presents it (Artifact 1A) — one signal, two consumers. Drawn from: REQ-1044's "checked and current" and Artifact 1A's "Is it fresh? Did it change upstream? Did anything break?" **Did we get that right — is the board pack's yes/no the same check you want to see for yourself, or a separate certification by the data team?**

## 9. Customer confirmation view

*Generated from this package for Marcus Bell. Readable in under three minutes; scores stay in the gate report.*

**The problem, in your words.** You present numbers you cannot verify, built on definitions nobody has agreed — "revenue" means bookings to Sales and recognized to Finance, and both wear the same name tag — and when a number breaks, you find out from the CFO in the room, or from a colleague's spreadsheet, hours to days later. You said it plainly: "I want to know before the meeting, not in it."

**What this package prioritizes, in your order:**

1. One agreed definition for each of the top metrics — recognized revenue, new bookings, pipeline coverage, active customers — each with a named owner, and the definition shown where the number appears.
2. Every top number shows its health next to it: fresh or stale, checks passed or failed, anything changed upstream.
3. When a number breaks, you and Dana's team hear it from the system when it happens — not in the meeting.
4. For this week's board pack: the four figures together, each with a yes or no on whether it has been checked and is current, before Friday's 9:00 AM freeze.
5. Last, and only after the above: the AI assistant comes back, answering only from metrics with agreed definitions and passing checks, and saying which definition it used.

**Set aside, visibly:** the per-rep leaderboard and the deal-slip forecast (your own words: wishes, not needs — and you ranked the leaderboard below the trust issues yourself); the "Pipeline Health Score" (it looks like pipeline coverage under a second name — the same trap as "revenue"); and the second "real revenue" column from Finance's ticket, whose underlying need — nobody quoting bookings as revenue — is carried by item 1 instead.

**One inference to rule on:** that the board pack's yes/no and the health you want to see next to a number are the same signal (see §8, Inference 1).

**The behavioral sentence** — to be recorded verbatim at confirmation. In discovery, you stated it this way: *"When the dashboard has been right, and visibly right, long enough that checking it by hand feels like a waste of my Monday — I'll close the spreadsheet."* And: *"I'll know it's working the first time a number breaks and I hear about it from the system before the CFO finds it."* (Marcus Bell, Artifact 1A.) Confirmation will record your sentence in your own words, exactly as you state it then.

**Customer answer:** ☐ confirm · ☐ confirm-with-changes · ☐ reject-back-to-discovery — *pending; confirmation is the customer's act and is not pre-filled by the drafting run.*

---

*End of package version 1. Drafted from frozen evidence set v1 only. Next step in the loop: the panel's Right Problem pre-gate, scoring, and the Challenger — this drafting run answers for the package there.*

```json
{
  "artifact": "customer-intent-package",
  "package_version": 1,
  "declared_problem": "Marcus Bell cannot defend the revenue numbers he presents because the top metrics carry no single agreed, owned definition, and nothing shows the health of a number or warns when it breaks"
}
```
