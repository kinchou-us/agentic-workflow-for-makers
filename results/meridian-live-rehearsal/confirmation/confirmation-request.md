# Confirmation Request — for Marcus Bell

The gate has scored this package PASS. Before it goes to the builder, the customer confirms it from this plain view.

---

**Customer decision: Pending.** The text below is a draft summary generated from the package.

> **Draft problem:** 

> - The dashboard and the assistant are answering with the wrong meaning for key metrics, and we keep finding out too late, sometimes in front of executives.

> **Draft priorities:** 

> 1. Agree what the core metrics mean, and show that meaning next to the number.

> 2. Show whether the number is healthy before anyone presents it.

> 3. Warn us before a meeting when something breaks.

> 4. Only then restart the AI pilot, and only on governed metrics.

> **Draft divergences and inferences:** 

> - The package treats “trust view” and “alerts” as separate needs because the evidence separates them.

> - We inferred the named business-side owner pairing for the metric-definition need; please confirm or correct it.

Review the [full draft intent package](customer-intent-package.md) before deciding.

---

Ask the customer to state what they will do differently in their own words. Record their answer separately from the draft.

To confirm, write confirmation-decision.json in this run folder with exactly: {"decision": "confirm"}
To decline: {"decision": "decline", "reason": "why, in the customer's words"}
Anything else — including no file at all — leaves the run parked. Silence is never confirmation.
