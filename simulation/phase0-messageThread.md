# Customer Evidence — Artifact 2: Message Thread (Phase 0 — evidence set v1, approved Nov 2, 2026)

**SIMULATED EVIDENCE.** This thread is fictional, written for this project from the customer persona (`phase0-customerPersona.md`), the outline in `phase0-customerEvidence.md`, and the Phase 0 research. Every person and event below is invented. The patterns are real; the people are not.

*Channel: **#revops-data** — a shared channel for Revenue Operations and the Data team. Span: three days.*
*Evidence metadata — Messages: Tuesday, October 20 – Thursday, October 22, 2026 · Harvested from the channel export on Tuesday, October 27, 2026 · Evidence set v1*

---

### Day 1 — Tuesday

**Rachel Kim** (VP of Sales) — 3:12 PM
> Screenshot attached. Dashboard says October pipeline coverage is 2.9×. My sheet says 3.4×. Board prep is Thursday. Which one is right?
> *[image: dashboard tile "Pipeline Coverage — 2.9×" beside a spreadsheet cell "3.4×"]*

**Priya Nair** (Senior Analyst, Data) — 3:19 PM
> On it. Checking freshness first — the warehouse load completed at 6:02 AM and all row counts look normal, so this isn't a stale-data thing. Digging into the coverage calc now.

**Tom Okafor** (Data Engineer) — 3:47 PM
> Found something. The CRM sync changed yesterday — the opportunity stage values got renamed upstream. "Closed Won" is now "Closed-Won." No announcement, no ticket, it just shipped in their release Monday 4:40 PM.
> Our pipeline model filters on the old value. Every deal that closed since then has been silently excluded from coverage. That's the gap — Rachel's sheet is right, the dashboard has been undercounting for about 26 hours.

**Priya Nair** — 3:52 PM
> Confirmed on my side: 41 closed deals missing from the model since Monday afternoon. Everything else reconciles. Fix is a one-line filter change plus a backfill — I can have corrected numbers within the hour, but the dashboard will keep drifting until the model deploys.

**Marcus Bell** (VP of Revenue Operations) — 4:05 PM
> This is why I keep the spreadsheet.

**Dana Whitfield** (Head of Data & Analytics) — 4:11 PM
> He's not wrong, and that's the problem. Tom — ship the fix and the backfill tonight, and add a check that fails loudly when a stage value appears that the model doesn't recognize. Priya — post the corrected coverage number here when it's live, and note the 26-hour window in the ticket. Rachel — corrected number within the hour, and I'm sorry your team found this before mine did. Again.

**Rachel Kim** — 4:13 PM
> Appreciate it. For Thursday I'll use the corrected figure — and Marcus's sheet as the cross-check, same as last time.

---

### Day 2 — Wednesday

**Jess Lindqvist** (Analytics Engineer) — 10:26 AM
> Separate thing, from the #ai-pilot-test channel. Someone asked the assistant a live one this morning:
>
> **Q:** "How's revenue tracking this month?"
> **Assistant:** "Revenue is tracking at **$3.31M** for October, pacing 6% ahead of September."
>
> That $3.31M is gross bookings again — signed, not recognized. Recognized is $2.94M. Same trap as the leadership demo. It's well-formatted, it's instant, it even cites a table. It's also the wrong definition, wearing a confident tone. I've muted the assistant in that channel until we decide what it may answer from.

**Dana Whitfield** — 10:31 AM
> Right call. The assistant isn't careless — it has no way to know "revenue" is contested, because *we* have no agreed definition written down anywhere it can consult. It picked the best-documented metric in the warehouse, which happens to be Sales' bookings model. Until definitions are governed, that thing is a confidence machine pointed at our most sensitive number.

**Marcus Bell** — 10:44 AM
> For the record: this is the entire problem in one screenshot. The tool isn't the issue. It answered from the same ambiguity the dashboard does. Fix the definition — one definition, one owner — and both of them start being trustworthy on the same day.

---

### Day 3 — Thursday

**Priya Nair** — 9:02 AM
> Closing the loop on Tuesday's break: fix and backfill deployed Wednesday 6:20 PM, unrecognized-stage check is live (it would have paged us at 4:41 PM Monday, one minute after the rename). Corrected coverage held at 3.4× through board prep. Total window where the dashboard was wrong: ~26 hours to detection, ~27 more to full correction — and detection was still a human with a spreadsheet.

**Dana Whitfield** — 9:15 AM
> Thank you, all. I want to name what this week actually showed, because it's the same week we've had five times now: the break was small, the fix was small, and the only monitoring system that worked was Marcus's Monday spreadsheet and Rachel's skepticism. I don't need a platform program. **I need to know before he does.** That's the whole requirement. Everything else is implementation.

---

*End of Artifact 2. Beats covered (per the outline): (1) a stakeholder finds it first, again — screenshot, dashboard vs. sheet; (2) the scramble — freshness checked, an unannounced upstream change found, break ~26 hours old; (3) Marcus, dry: "this is why I keep the spreadsheet"; (4) the AI assistant in a test channel answers with the wrong revenue definition — confident, well-formatted, wrong; (5) Dana closes with what she wishes existed: "I need to know before he does."*
