# Customer Evidence — Artifact 1B: Builder-Lead Briefing with Dana Whitfield (Phase 0 — evidence set v1, approved Nov 2, 2026)

**SIMULATED EVIDENCE.** This briefing is fictional, written for this project from the customer persona (`phase0-customerPersona.md`), the outline in `phase0-customerEvidence.md`, and the Phase 0 research. Dana Whitfield, Meridian Lane, and every event below are invented. The patterns are real; the people are not.

*Setting: a recorded context briefing, ~20 minutes. Interviewer (I) and Dana Whitfield (D), Head of Data & Analytics — the delivering team's voice.*
*Evidence metadata — Captured: Tuesday, October 27, 2026, 2:00–2:21 PM · Recorded session, transcribed · Evidence set v1 · Speaker: Dana Whitfield (builder lead)*

---

**I:** Start with the ticket stream. What does a normal month look like for your team?

**D:** Fifteen to twenty tickets a month that all say the same sentence in different fonts: "your number doesn't match mine." A regional director's sheet says one thing, the dashboard says another, and my team drops whatever we were doing to figure out who's right. Usually the dashboard is *explainably* wrong — there's a reason, there's always a reason — but "explainable afterward" is not the same as trustworthy.

The part that actually keeps me up: the detection lag. In most of these tickets, the stakeholder found the problem before we did. Hours later, sometimes days. My private fear, and I'll say it plainly because it's the whole ballgame: **my team doesn't find our data problems. Our business partners find them for us — in front of executives.**

**I:** Give me one break, start to finish.

**D:** August. Our CRM extract — the nightly sync that feeds the pipeline and revenue models — arrived *partial*. About 60% of the rows. A vendor-side job had failed halfway and retried in a way that looked successful, so every downstream check that asked "did the file arrive?" said yes. The file arrived. It was just missing two-fifths of the business.

The dashboard ran on partial data for two days. Pipeline coverage sagged by a few points, which looked like a soft week, not a broken pipe — that's the insidious part, the numbers were *plausible*. A sales ops manager spotted it because her region's number was lower than her own team's submissions, which is impossible. She filed the ticket. We traced it in about three hours once we knew where to look. The break was roughly forty hours old by then. Forty hours of decisions made on five-eighths of the business, and the person who caught it works in sales ops.

**I:** And the definition fights — you're the referee?

**D:** Referee, translator, and occasional hostage negotiator. Exhibit A is "revenue." Sales means gross bookings — what got signed. Finance means recognized revenue — what we're allowed to count. Both are legitimate concepts! The sin isn't either definition; it's that both live in the warehouse under the same name, and every consumer picks whichever one their tool surfaces first. Marcus presented bookings *as* revenue in an exec review in September because the dashboard did exactly that. He took the hit for a naming collision in my warehouse.

Exhibit B is "active customer." Product means an account with any login in 30 days. Customer Success means paid seats with activity. Finance means under active contract. Three definitions, all defensible, zero owners, and no tie-breaker — when they collide in a meeting, the loudest VP wins, which is not a governance model.

**I:** The AI pilot. What happened technically?

**D:** The assistant was connected to the warehouse with a semantic layer that was really just table and column names plus whatever descriptions someone had typed in over the years. Asked "what was revenue last quarter," it found two candidate metrics, picked the one with the more complete description — gross bookings, which Sales' team had documented lovingly — and answered with total confidence. There was no definition layer for it to consult, no notion that "revenue" was contested ground, and no check that compared its answer against Finance's governed figure before a human saw it. It didn't make a reasoning error. It made a *governance* error, at machine speed, in a leadership demo. When leadership said "come back when the data is ready," the concrete translation is: agreed definitions, owned by named people, quality checks passing on the metrics it's allowed to touch, and the assistant able to say which definition it used. That's the bar. It's a fair bar.

**I:** Your constraints, for the record.

**D:** Team of seven — data engineers, analytics engineers, analysts — and no new hires coming. The warehouse and the BI tool stay; anything we build sits on top of them. And leadership's patience is measured in weeks, not quarters: Marcus's spreadsheet is five months old, and every month it works, it becomes more load-bearing. If we don't land a visible win soon, Front 1 hardens into permanent spreadsheet culture and the AI pilot gets cancelled outright instead of paused.

**I:** What does your team need, for itself?

**D:** Two things. First, **a trust view we can open before the business calls** — for each of the top metrics: is it fresh, did its checks pass, did anything change upstream, what's its current status. Today I learn about my own platform's health from the ticket queue. Second, **alerts that reach my team before Marcus** — the break should page us when the check fails, not when a VP gets embarrassed. Detection by stakeholder is the disease; everything else is symptoms.

**I:** Last thing. Your goal, in one sentence.

**D:** "Marcus closes the spreadsheet." If the VP of Revenue Operations voluntarily stops rebuilding our numbers by hand every Monday, we've won — it means the definitions are agreed, the checks are real, and he'd hear about a break from us before he hears about it from the CFO. Everything I just described is in service of that one sentence.

---

*End of Artifact 1B. Beats covered (per the outline): (1) the ticket stream — volume, tone, detection lag; (2) a recent break end to end — partial ingestion, ~40 hours undetected, found by a stakeholder; (3) the definition fights (revenue; active customer) with no owner and no tie-breaker; (4) the AI pilot post-mortem, technical side, and what "data is ready" concretely requires; (5) constraints — team of 7, no new hires, stack stays, weeks not quarters; (6) her operational needs — the trust view and alerts before Marcus; (7) her goal sentence.*
