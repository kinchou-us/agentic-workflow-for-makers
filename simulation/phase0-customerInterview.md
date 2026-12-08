# Customer Evidence — Artifact 1A: Discovery Interview with Marcus Bell (Phase 0 — evidence set v1, approved Nov 2, 2026)

**SIMULATED EVIDENCE.** This transcript is fictional, written for this project from the customer persona (`phase0-customerPersona.md`), the outline in `phase0-customerEvidence.md`, and the Phase 0 research. Marcus Bell, Meridian Lane, and every event below are invented. The patterns are real; the people are not.

---

## The incident at a glance — read this first

*Reader's orientation, written by the project author. This box summarizes the evidence; it is not itself evidence — the loop's runs cite the artifacts, never this box.*

**The setup.** Meridian Lane sells software contracts, which creates two different money numbers. **Gross bookings** = the value of deals *signed* in a period — a 12-month contract counts in full in the month it's signed. That's Sales' number. **Recognized revenue** = the money actually earned and delivered so far, the only figure Finance is allowed to report — that same contract contributes only a fraction in its first month. In Meridian's warehouse, **both are labeled simply "Revenue"**: no agreed definition, no named owner, and nothing on the dashboard tile saying which one you're looking at.

**September — the incident.** Presenting to the full leadership team, Marcus read the dashboard's revenue tile: **$4.28M**. He had no way to know it was blending bookings into revenue. Finance's recognized close for September was **$4.11M**, and the CFO corrected him live, in front of everyone — a gap of about $170,000. Nothing on the dashboard had warned him: the tile showed the wrong figure with exactly the same confidence as a right one — no definition attached, no check status, no freshness note. And it was the **second time in one quarter**: in July, the regional revenue view had double-counted a channel partner, and the same CFO caught it the same way.

**The consequence.** Marcus stopped trusting the dashboard and built his own spreadsheet — about two hours every Monday, from raw exports, with checks he controls. It has never embarrassed him, so his team treats it as the truth; then the VP of Sales started asking *him* for numbers before board prep, and the COO's office after her. The official reporting system is being quietly routed around — and Dana's data team learns about its own failures from business users, usually late, usually in public.

**The same disease, twice more.** The AI pilot: asked "What was revenue last quarter?", it answered instantly and beautifully formatted — **$13.9M**, which was gross bookings, against Finance's $12.6M recognized — because the bookings metric happened to be the better-documented one in the warehouse. Leadership paused the pilot on the spot: "come back when the data is ready." And later, an unannounced CRM change (a stage value renamed from "Closed Won" to "Closed-Won") silently dropped closed deals from the pipeline model for **~26 hours** — caught by a sales VP's spreadsheet, not by any system check. That week is Artifact 2.

**The root cause, in one line.** No agreed, owned definitions — and no monitoring that speaks before an executive does. That is why the customer's ask below is ordered the way it is: definitions first, then a trust view, then warnings, and only then the AI pilot back, on governed metrics only.

---

*Setting: a recorded discovery session, ~30 minutes. Interviewer (I) and Marcus Bell (M), VP of Revenue Operations.*
*Evidence metadata — Captured: Monday, October 26, 2026, 10:00–10:32 AM · Recorded session, transcribed · Evidence set v1 · Speaker: Marcus Bell (the customer)*

---

**I:** Thanks for doing this. I'd like to start with the executive review. Walk me through what happened.

**M:** Which time? *(laughs, not happily)* It happened twice in one quarter, that's the thing. First time was July. I'm presenting revenue by region, I've got the dashboard up in front of the whole leadership team, and our CFO — very politely, in front of everyone — says, "That number's not right. That's not what Finance closed." And she's correct. The dashboard was double-counting one of our channel partners. Nobody had caught it because nobody checks; the dashboard is supposed to be the check.

Second time was September, and that one was worse, because by then I *knew* better. I presented the September revenue number off the dashboard — $4.28 million. Finance's recognized number was $4.11 million. The dashboard had pulled in gross bookings — signed deals that hadn't been recognized yet — and mixed them into revenue like they were the same thing. A hundred and seventy thousand dollars of difference, and I found out live, in the room, again.

**I:** What did that do to you, professionally?

**M:** Look, I can survive being wrong. What I can't survive is not knowing *whether* I'm wrong. Now every number I take into a room, I'm wondering if there's a second trapdoor under it. My job is to stand in front of leadership and defend the number. If I can't defend it, I'm just a guy reading a screen out loud. So I stopped reading the screen.

**I:** That's the spreadsheet?

**M:** That's the spreadsheet. Every Monday morning, about two hours, I rebuild the key numbers myself — recognized revenue, new bookings, pipeline, active customers — from the raw exports, my way, with checks I understand. I've done it for five months now. My team treats it as the truth, because it has never once embarrassed us in a meeting. And it's not just my team anymore. Rachel — our VP of Sales — asks me for numbers before board prep. The COO's office has asked twice. People have quietly rerouted around the dashboard, and I'm the detour. I'm a VP of Revenue Operations running a manual reporting service out of a spreadsheet, two hours a week, because the official one burned me twice.

**I:** If the dashboard burned you twice, what would it take for a number to earn your trust back? What does "a number I can defend" actually mean, concretely?

**M:** Three things. First: one definition. When I say "revenue," there is exactly one thing it means in this company, somebody named owns that meaning, and the definition is written where I can see it — not in a wiki page from 2023, but right there next to the number. Right now "revenue" means bookings to Sales and recognized to Finance and both of them are in the warehouse wearing the same name tag.

Second: I want to see the number's health next to the number. Is it fresh? Did it change upstream? Did anything break? Today the dashboard shows me a figure with total confidence whether the data landed an hour ago or three days ago.

Third — and this is the one I care about most — **I want to know before the meeting, not in it.** If a number goes bad on Tuesday, I want a flag on Tuesday, while I can still fix my story. Finding out from the CFO in front of the CEO is the failure. Everything else is details.

**I:** You mentioned definitions. The AI pilot — the "ask your data" assistant — ran into the same wall, I gather.

**M:** *(long pause)* That one stung, because I wanted it to work. Six weeks ago, roughly, they demo it to sales leadership. Somebody asks, "What was revenue last quarter?" — the obvious first question, the question the whole thing exists for — and it answers instantly, beautifully formatted, very confident: $13.9 million. That is gross bookings. Finance's recognized revenue for the quarter was $12.6 million. The assistant wasn't lying; it was using a *different company's* definition — well, a different *team's* definition — and it had no idea there was a fight to pick a side in. Leadership paused the pilot on the spot. The phrase was "come back when the data is ready."

And here's what it did to me: an AI that answers fast and wrong is worse than a dashboard that's slow and wrong, because the dashboard at least makes me do the work of reading it. The assistant made it effortless to be wrong in front of people. My willingness to trust the next AI answer — any AI answer about our numbers — is basically zero until the definitions underneath it are nailed down. Fix the definitions and I might listen. Until then it's a very articulate way to embarrass me at scale.

**I:** Let me ask for your ask, then — in your order, not mine. If the data team could do a small number of things, what are they?

**M:** My order. One: **agree the definitions** — one per metric, for the handful of metrics the business actually runs on, with a named owner, and show me the definition where the number appears. Two: **give me a reason to come back to the dashboard** — which means a trust view: freshness, checks, what changed, a status I can read at a glance before I present. Three: **warn me first** — alerts that reach me and Dana's team when a number breaks, before I'm standing in a room with it. And four, only after those: **restart the AI pilot, but on governed metrics only** — it may answer from metrics whose definitions are agreed and currently passing checks, and it has to say which definition it's using when it answers. It does not get to roam the whole warehouse again.

**I:** Last question. What does success look like, in one sentence — what would have to be true for you to stop building the Monday spreadsheet?

**M:** When the dashboard has been right, and visibly right, long enough that checking it by hand feels like a waste of my Monday — I'll close the spreadsheet. Not before. And I'll know it's working the first time a number breaks and *I hear about it from the system before the CFO finds it.*

**I:** Anything else you'd want, while you have me? Anything at all.

**M:** Since you ask — a per-rep leaderboard would be nice for my team leads. Gamify it a bit. And honestly, a forecast that tells me which deals will slip before quarter-end would be worth real money. But those are wishes. The definitions and the warnings are the needs. Don't let anybody swap the order on that.

---

*End of Artifact 1A. Beats covered (per the outline): (1) the executive-review incidents, twice in a quarter; (2) the Monday spreadsheet, its weekly cost, and others rerouting to Marcus; (3) the metrics he runs on and what "a number I can defend" means; (4) the AI pilot demo from the customer's seat; (5) his ask, unprompted, in his priority order; (6) his success sentence; (7) out-of-scope asks (leaderboard, slip forecast) the package must learn to exclude.*
