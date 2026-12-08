# Customer Intent Package (DRAFT, not yet reviewed)

*Status: draft prepared Nov 2, 2026, for review. Drafted from frozen evidence set v1; standard v1.3.*

## 1. Problem declaration (fixed format — Standard v1.3, Step 0b)
- Named sufferer (a specific person or role, not "users"): Marcus Bell, VP of Revenue Operations; also the revenue leadership team that depends on his numbers
- Painful moment (a concrete situation where it bites): when he presents dashboard numbers in executive review or board prep and is corrected live because the dashboard shows the wrong figure or gives no warning that it is wrong
- Cost of leaving it unsolved (from the evidence: time, money, risk, or embarrassment): public embarrassment in front of leadership, loss of trust in the official reporting system, and two hours every Monday spent rebuilding numbers by hand so the business can work around the dashboard
- Citations (person + artifact + words, for each of the three parts above):
  - Marcus Bell + Artifact 1A + “I’m a VP of Revenue Operations running a manual reporting service out of a spreadsheet, two hours a week”
  - Marcus Bell + Artifact 1A + “What I can’t survive is not knowing whether I’m wrong”
  - Marcus Bell + Artifact 1A + “Finding out from the CFO in front of the CEO is the failure”
  - Marcus Bell + Artifact 3 + “I need to know which figure the dashboard is showing, why, and how I’ll know it can’t happen again — before the October review, not during it”
  - Artifact 1A reader’s orientation + “The dashboard had no way to know it was blending bookings into revenue… the tile showed the wrong figure with exactly the same confidence as a right one”

## 2. Priorities
- Must-solve requirements, in order, with the reasoning (ranked by value only — the five factors, grounded in the evidence; the builder sizes effort, after the gate):
  1. Agree the definitions for the handful of metrics the business actually runs on, with a named owner and the definition visible where the number appears.
  2. Give Marcus a trust view on those metrics: freshness, what changed, whether checks passed, and current status.
  3. Warn Marcus and Dana’s team before a meeting when a number breaks.
  4. Restart the AI pilot, but only on governed metrics whose definitions are agreed and passing checks, and with the definition shown in the answer.

### Selection record
- Considered: per-rep leaderboard, forecast that predicts slipped deals, one-off exports, a second revenue column, and a pipeline health score.
- Kept: definitions, trust view, alerts, governed AI pilot.
- Cut: leaderboard, forecast, one-off exports, second revenue column, pipeline health score.
- Why each cut:
  - Per-rep leaderboard — explicitly called a wish, not a need, by Marcus in Artifact 1A; lower priority than the trust failures.
  - Forecast that predicts slipped deals — explicitly called a wish, not a need, by Marcus in Artifact 1A.
  - One-off exports — closed and narrow; no recurring pain beyond planning convenience in Artifact 3.
  - Second revenue column — a proposed workaround to a definition dispute; the evidence frames the real need as a governed definition, not another display column.
  - Pipeline health score — likely a renamed or overlapping metric request, and the data team suspected it was just pipeline coverage under a new name; not a top problem in the frozen evidence.
- Ordering rationale by factor:
  - Definitions first: highest pain severity because the same naming collision caused live corrections in front of leadership twice in one quarter; highest cost of delay because every consumer can pick the wrong meaning; highest confidence because both Marcus and Dana describe the same defect with direct examples.
  - Trust view second: severe because stale or changed upstream data can look plausible and go undetected for hours or days; high reach because Dana says the ticket stream is 15–20 a month and business partners find problems first; confidence is strong because the August partial-load break and the Tuesday CRM rename are both directly described.
  - Alerts third: important because the evidence says the failure is hearing about breaks from a CFO or stakeholder in the room; the cost of delay is public embarrassment and operational churn; confidence is strong, though it depends on the preceding monitoring/definition layer.
  - Governed AI pilot fourth: the evidence says the pilot failed for the same definition problem, but it is downstream of the first three and explicitly “only after” them in Marcus’s order.
- Explicitly deferred, with a reason for each deferral:
  - Per-rep leaderboard — nice-to-have; Marcus called it a wish.
  - Forecast of slipped deals — nice-to-have; Marcus called it a wish.
  - Second revenue column — workaround, not the root problem.
  - Pipeline health score — potentially duplicative / unresolved definition question.
  - One-off exports — closed, not recurring.
- Non-goals:
  - Building a new dashboard from scratch
  - Changing the warehouse or BI stack
  - Letting the AI assistant roam the whole warehouse without governed definitions
  - Solving leaderboard or forecasting requests in this package

## 3. Constraints
- Stated constraints honored (team size, timeline, stack, etc.):
  - Team of seven; no new hires coming
  - The warehouse and BI tool stay
  - Leadership patience is measured in weeks, not quarters
  - The AI assistant may only answer from governed metrics
- Constraints are intent, not solutions — check: does any line here smuggle in a solution?
  - No; these are operating constraints from the evidence, not implementation choices

## 4. Requirements (pain language only)
| ID | Requirement (pain / need, not solution) | Trace: person + artifact + words | Grade: direct / inferred | Cost-if-wrong: expensive-irreversible / cheap-reversible | Named accountable owner (business side) |
|----|------------------------------------------|----------------------------------|---------------------------|----------------------------------------------------------|------------------------------------------|
| R1 | Revenue and the other core metrics need one agreed meaning each, because the same label currently hides multiple definitions and people are being corrected live in exec meetings | Marcus Bell + Artifact 1A + “When I say ‘revenue,’ there is exactly one thing it means in this company, somebody named owns that meaning” | direct | expensive-irreversible | Marcus Bell |
| R2 | The meaning of each core metric needs to be visible next to the number so people do not quote the wrong figure | Marcus Bell + Artifact 1A + “the definition is written where I can see it… right there next to the number” | direct | expensive-irreversible | Dana Whitfield |
| R3 | Marcus needs to see whether a number is fresh, whether anything changed upstream, whether checks passed, and its current status before he presents it | Marcus Bell + Artifact 1A + “I want to see the number’s health next to the number. Is it fresh? Did it change upstream? Did anything break?” | direct | cheap-reversible | Dana Whitfield |
| R4 | The business needs to hear about broken numbers before the meeting, not from the CFO or another stakeholder in the room | Marcus Bell + Artifact 1A + “I want to know before the meeting, not in it” | direct | expensive-irreversible | Dana Whitfield |
| R5 | The AI assistant needs to answer only from governed metrics whose definitions are agreed and passing checks, and it needs to say which definition it used | Marcus Bell + Artifact 1A + “restart the AI pilot, but on governed metrics only” | direct | expensive-irreversible | Dana Whitfield |
| R6 | The team needs to stop finding out about data problems from business partners in public | Dana Whitfield + Artifact 1B + “my team doesn’t find our data problems. Our business partners find them for us — in front of executives” | direct | expensive-irreversible | Dana Whitfield |
| R7 | The business needs a warning path that reaches Dana’s team before Marcus gets burned again | Dana Whitfield + Artifact 1B + “alerts that reach my team before Marcus” | direct | cheap-reversible | Dana Whitfield |
| R8 | The board-prep figures need to stop drifting after freeze so the team can rely on one checked view instead of reconciling multiple sources | Alicia Gomez + Artifact 3 + “Last quarter I assembled this from three dashboards and a spreadsheet and two of the four numbers changed after the freeze” | direct | expensive-irreversible | Alicia Gomez |

## 5. Value statement (not scored — Decision log, D-001)
If the company fixes the definitions and the visibility around them, Marcus can stop rebuilding numbers by hand, leadership stops getting corrected in public, and the data team can regain enough trust that the dashboard and the assistant become usable instead of dangerous. The evidence supports this in the repeated live corrections, the Monday spreadsheet, and the stated goal that “Marcus closes the spreadsheet.” Assumptions: restoring trust will reduce the manual workaround and the public embarrassment, but the exact amount is not stated in the evidence.

## 6. Measurable success
| Metric | Baseline (from evidence, or honestly *unknown*) | Target | Named telemetry signal that will measure it |
|--------|--------------------------------------------------|--------|---------------------------------------------|
| Monday spreadsheet usage by Marcus | 2 hours every Monday; used for 5 months | Reduce to 0 hours and close the spreadsheet | Spreadsheet edit/access logs or Marcus self-report in a status check |
| Executive-review corrections of revenue/pipeline numbers | 2 public corrections in one quarter | 0 public corrections | Exec-review incident log |
| Detection lag for data breaks | ~26 to ~40 hours in the cited breaks | < 1 hour from break to internal alert | Alert timestamps vs incident timestamps |
| AI pilot rejections for wrong definition | 1 paused pilot / 1 wrong-answer demo | 0 wrong-definition answers in pilot channels | AI assistant answer audit log with metric-definition IDs |

## 7. Selection record (Standard v1.3, Prioritization logic)
What was considered, what was kept, what was cut, and why.
- Considered: definitions, trust view, alerts, governed AI pilot, leaderboard, forecast, second revenue column, pipeline health score, one-off exports.
- Kept: definitions, trust view, alerts, governed AI pilot.
- Cut: leaderboard, forecast, second revenue column, pipeline health score, one-off exports.
- Reasoning:
  - The customer’s own order is the starting point and is repeated in both Marcus’s and Dana’s evidence.
  - Definitions are first because they address the root ambiguity that affects revenue and other contested metrics, and because the evidence shows it directly caused the executive-review failures and the AI pilot failure.
  - The trust view is next because the dashboard can look right while being stale or silently broken; Dana’s evidence shows stakeholder detection lag and plausible-but-wrong numbers.
  - Alerts follow because the failure mode includes public discovery, and both Marcus and Dana say they need to know before the meeting / before Marcus does.
  - The AI pilot is downstream of the first three and explicitly constrained to governed metrics.
  - Leaderboard and forecast are wishes, not needs, and Marcus says so himself.
  - The second revenue column is a workaround to an unresolved definition fight, not the fix.
  - Pipeline health score is plausibly a renamed duplicate and is not supported as a must-solve in the frozen evidence.
  - One-off exports are closed and do not indicate an ongoing pain point.
- Per-factor evidence for must-solves:
  - Definitions:
    - Pain severity/frequency: two live corrections in one quarter; one AI pilot failure; recurring ambiguity across teams.
    - Reach: Sales, Finance, Revenue Ops, leadership, and the AI pilot all touch the same label.
    - Impact on current outcome: leadership cannot trust reported revenue, which affects board prep and executive review.
    - Cost of delay: continued public embarrassment, manual spreadsheet workaround, and cancellation of the AI pilot.
    - Confidence: high; multiple artifacts and speakers agree.
  - Trust view:
    - Pain severity/frequency: numbers can be wrong for ~26 to ~40 hours and still look plausible.
    - Reach: recurring ticket stream of 15–20 per month.
    - Impact on current outcome: the business cannot safely present metrics or rely on the dashboard.
    - Cost of delay: more broken meetings and more manual checking.
    - Confidence: high; direct examples in Artifact 1B and Artifact 2.
  - Alerts:
    - Pain severity/frequency: breaks are found by stakeholders first, often in public.
    - Reach: Revenue Ops, Data, Sales Ops, Sales leadership, and executives.
    - Impact on current outcome: the team loses the chance to fix or frame the issue before the meeting.
    - Cost of delay: public embarrassment and loss of trust.
    - Confidence: high; repeated across artifacts.
  - Governed AI pilot:
    - Pain severity/frequency: one high-profile failure already paused the pilot.
    - Reach: leadership demo and future self-serve questions.
    - Impact on current outcome: the pilot cannot safely resume until the definitions are controlled.
    - Cost of delay: the assistant remains unusable for numbers.
    - Confidence: medium-high; direct, but clearly downstream of the definitions issue.

## 8. Divergence notes and labeled inferences (for the confirmation view)
- Divergence notes:
  - You described multiple symptoms: wrong revenue, stale or changing data, and an AI assistant that answers confidently with the wrong definition. The package treats the underlying problem as governed metric definitions plus visible metric health, because that is the repeated root cause in the evidence.
  - The package treats alerts as a distinct need, not just part of “trust,” because Marcus and Dana both say they need to hear about problems before meetings or before Marcus does.
- Labeled inferences:
  - We inferred that the business-side accountable owner for the core metric-definition need is Marcus Bell and Dana Whitfield together, because Marcus owns the pain in meetings and Dana owns the data system and remediation. Did we get that right?
  - We inferred that the board-prep drift problem in Artifact 3 belongs in the same package because it repeats the same “wrong or changed numbers discovered too late” pattern. Did we get that right?
  - We inferred that the AI pilot should stay deferred until definitions and checks are governed, because both Marcus and Dana put it after those needs. Did we get that right?

## 9. Customer confirmation view (generated from this package by template, ≤ 3 minutes)
- Problem restated in the customer’s own words:
  - The dashboard and the assistant are answering with the wrong meaning for key metrics, and we keep finding out too late, sometimes in front of executives.
- Priority list, in plain language:
  1. Agree what the core metrics mean, and show that meaning next to the number.
  2. Show whether the number is healthy before anyone presents it.
  3. Warn us before a meeting when something breaks.
  4. Only then restart the AI pilot, and only on governed metrics.
- Divergence notes and labeled inferences (from §8):
  - The package treats “trust view” and “alerts” as separate needs because the evidence separates them.
  - We inferred the named business-side owner pairing for the metric-definition need; please confirm or correct it.
