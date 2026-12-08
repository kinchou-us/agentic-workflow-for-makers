Diagnosis: the reproduced output counts 47 of the 88 deals in the extract. The seed record says 41 deals carry the stage value "Closed-Won" and sum to $500,000; $3,400,000 − $500,000 = $2,900,000, and $2,900,000 against the $1,000,000 quota is exactly the reported 2.90x. The missing deals are precisely the renamed ones, and transform.js is where deals are dropped.

```json
{
  "root_cause": "transform.js decides whether a closed deal counts by comparing deal.stage to the literal string 'Closed Won' (countsTowardCoverage). The CRM renamed the stage to 'Closed-Won'; that value matches neither the literal nor OPEN_STAGES, so all 41 renamed deals fall through both checks and are silently excluded — no error, no log line, no warning.",
  "file": "transform.js",
  "line_hint": "countsTowardCoverage — the comparison `deal.stage === CLOSED_WON_STAGE` and the OPEN_STAGES membership check",
  "evidence": "seed.js reports 41 'Closed-Won' deals summing $500,000 of the $3,400,000 extract; the reproduced run counts 47 deals and coverage 2.90x, and (3400000 − 500000) / 1000000 = 2.90 exactly. The only filter in the pipeline is transform.js's stage comparison, and its own header comment names this exact failure mode ('Silence is the bug's shape')."
}
```
