# Run log design — one stream per run holds the full loop

## The problem

A run's evidence is spread across many small files. Every time the
runner asks the model a question (a "mind call"), it saves three
files: what was asked, what the model said, and a small record about
the call. A full run asks about fourteen questions, so that is about
forty-two files for one run — plus the run's other records. That is
hard to track, and it is hard to see the whole run at once.

The wish (the Splunk comparison): every step sends a log event, and
the events collect into one stream that shows the full loop — the
whole run, start to finish, in one place.

## The design

**One stream per run: `run-log.jsonl`.** The run already writes
this file — one JSON object per line, one line per event, in the
order things happened. The mind-call content now goes into that
same stream, instead of a separate file. There is no separate
call-log file. Each line is its own event, so a log reader can
treat each line separately and follow the run step by step.

Each mind-call event carries the standard log fields (time, run
name, agent, stage, event name, what went in, what came out,
outcome, a plain-language sentence) plus a `call` object:

- the call's name (for example `drafting`, `challenger`, `patch-round-1`)
- the stage that made the call, and which agent (the product side or the builder side)
- the shape the answer had to match (the schema name)
- when the call was made, and when it was answered
- how many tries it took, and whether the call ended answered, invalid, or failed
- a reference to the request, and a reference to the response — never the full text
- the small structured data inline: the machine-read fields (only the small safe values — anything large is a reference), the shape errors, and the feedback text when an answer came back in the wrong shape
- the prose as a reference, never the text — the prose is free-form content (for a drafting call it is the whole customer intent package), so it always stays behind a reference to the response file

## The reference

A reference points to the exact file without copying it. It has four parts:

- `kind`: always `artifact` — it points to a file
- `path`: where the file lives inside the run folder, for example `mind-calls/drafting.request.md`
- `sha256`: a fingerprint of the file's exact bytes — if even one character changes, the fingerprint changes, so it pins the exact version
- `bytes`: how big the file is

Large or sensitive payloads are always references, never full text
in a log line: the full prompt (which holds the frozen evidence
word for word), the full answer, the source evidence, and the
prose. That keeps the log searchable without copying private
material into it. It does not make the raw log safe to publish
as-is: a short free-form field the model supplies (a declared
problem, a short label) still goes inline, because length alone
cannot tell a safe label from content. Publishing the log takes
either an export built on a real field allowlist (only known-safe
fields inline, everything else a reference) or a separate scrub
of the raw log before it leaves the run folder.

The publishable boundary for the machine-read fields: only small
safe values are inlined — numbers, booleans, short strings (up to
200 characters), and small objects and arrays made of those (a
scores object, a verdict, a count). Anything larger — a long
string, a block of replacement code, a big object — is replaced
with a reference to the response file, which holds the full
content. Length alone is not the rule: a short string can still
be code or private content, so field names that always carry a
free-form payload (replacement, patch, code, prose, text, content,
body, diff, source) are always a reference, whatever their length.
And limiting single strings is not enough on its own: a large
collection of short strings is still a large payload, so a
collection whose serialized form passes 4,096 bytes is a reference
as a whole. And an object that claims to be an artifact reference
is never trusted: its path and fingerprint come from the model,
and a fabricated claim with a long path would survive inline
(the branch returns before the size check). The sanitizer drops
the model's claim entirely and uses the trusted response
reference for this call instead — the reference the system built
for the response file that holds the full answer. The shape is kept, so
a reader still sees which fields exist and can follow the reference
for the rest. The errors and the feedback text stay inline: they
are short diagnostic messages (the shape errors and the note
telling the model what to fix), not document or code payloads.

A reference pins the bytes as they were when the event was logged:
it records the path and the fingerprint of the response file at
that moment. If a working file is later overwritten — a retry
replaces the answer file with a corrected answer — the earlier
reference becomes unresolvable: the stored fingerprint no longer
matches the only file at that path, so the earlier answer's bytes
cannot be recovered from the log. The errors and feedback from
that attempt stay inline in the log, so the attempt's substance
(what was wrong, and what the model was told to fix) is not lost,
but the exact earlier answer text is. Keeping an immutable,
versioned copy of each response so old references stay resolvable
is separate future work, not part of this change.

## How the runner writes it

The mind-call adapter (`mind.js`) is the one door every call goes
through, so the log is written there — no stage has to learn a new
habit.

- When a call is made, the adapter appends one event: the call
  name, stage, agent, schema, the time, and a reference to the
  request file. The call is marked waiting.
- When an answer is read back and it matches its shape, the
  adapter appends one event: the call name, stage, agent, the
  tries, the time answered, a reference to the response file, the
  sanitized fields inline (small safe values only), and the prose
  as a reference.
- When an answer comes back in the wrong shape, the adapter
  appends one event for that too (invalid, the errors, the feedback
  text), and a later good answer appends its own event — the log
  is a sequence, and reading it back merges the events into one
  entry per call.
- Reading an already-answered call again appends nothing: if the
  same answer is already logged, the adapter leaves the log alone.

There is only one event per step. The stage helper that issues a
call does not log a second summary line for the same step — the
adapter's event is the record. The one exception is the stub
provider's own event (it files canned answers), which is a
different action and keeps its own line.

## How the runner reads answers back — unchanged

The way answers get into a run does **not** change. The operator
still files one answer at a time, only after the call has been
made, by writing the answer file for that call. The stub provider
still files its canned answers the same way. The adapter still
reads the answer file and checks its shape. The log is written
*alongside* that flow, not instead of it — so the pause-and-wait
flow, the retry bound, and the feedback file all work exactly as
before.

## What stays a separate file, and why

Some files the runner or the operator needs in order to work, so
they stay as files. The log is the record; these are the working
parts:

- The answer file and its small record (`mind-calls/*.response.md`,
  `*.meta.json`). The adapter reads the answer from the file, and
  the record holds the tries and the outcome. The operator files
  the answer by writing the file.
- The confirmation decision (`confirmation-decision.json`). The
  operator files it; the runner reads it to decide confirm,
  decline, or parked.
- The confirmation request (`confirmation-request.md`). The relay
  reads it to send it to the customer.
- The package and the gate report. They are deliverables, and
  later steps read them back.
- The stage records (panel record, pre-gate record, Challenger
  record, verdict, and the rest). Later steps read them back to
  build the gate report and the verdict, and the runner uses
  "does this file exist" to know a stage is done and skip it when
  a run restarts.
- The frozen evidence, the handoff, and the builder's code and
  round records. The runner reads the evidence to draft and score;
  the builder reads the handoff and the code it is fixing.

The human-readable documents stay as their own files too — the
package, the gate report, the run summary, the build report, the
commitment record. They are the story a person reads. Only the
machine receipts consolidate into the log.

## How to read the log

Open `run-log.jsonl` in a run folder. Each line is one event, in
the order things happened. Lines with a `call` object are the model
calls; the other lines are the run's other steps. To follow one
call, find its lines by the call name — the issued line holds the
request reference, the answered line holds the response reference
and the fields. To check a reference, read the file it names and
compare its fingerprint.

## What this does not do

- It does not change what the model is asked, or how answers are checked.
- It does not change the pause-and-wait flow for in-session answers.
- It does not consolidate the stage records (panel record,
  Challenger record, verdict) or the human-readable documents —
  those stay as they are.
- It does not touch PR #28, which keeps the old way (one file per
  call) as the legacy record.
- It does not change which files a run's shared record carries.
  That is a separate decision.
