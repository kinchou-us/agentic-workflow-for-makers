/*
 * mindCallLog.js — the mind calls' content, in the run's one log.
 *
 * Every mind call is recorded as a structured event in the run's
 * single log stream, <runDir>/run-log.jsonl — one JSON object per
 * line, one line per event, so a log reader treats each line as its
 * own event. There is no separate call-log file: the call content
 * goes into the same stream as every other run event.
 *
 * Each mind-call event carries the standard log fields (timestamp,
 * runId, agent, stage, event, inputs, outputs, outcome, detail)
 * plus a `call` object:
 *
 *   { callId, schema, stage, agent, issuedAt, answeredAt,
 *     attempts, status, request, response, fields, prose,
 *     errors, feedback }
 *
 *   status    — 'awaiting' | 'answered' | 'invalid' | 'failed'
 *   attempts  — how many invalid answers were filed (0 while waiting)
 *   issuedAt / answeredAt — ISO times; answeredAt is null until answered
 *   request / response — a REFERENCE, never the full text:
 *       { kind: 'artifact', path, sha256, bytes }
 *     The path is the working file inside the run folder
 *     (mind-calls/<callId>.request.md or .response.md); the sha256
 *     pins the exact bytes, so the reference identifies the content
 *     without copying it into the log. Large or sensitive payloads —
 *     the full prompt (which embeds the frozen evidence), the full
 *     answer, the source evidence — are always references, never
 *     full text in a log line.
 *   fields / prose / errors / feedback — small structured data,
 *     logged inline: the machine-read fields (sanitized — only
 *     small safe values are inlined, anything large or free-form
 *     is a reference, see sanitizeForLog), the prose (always a
 *     reference, never the text), the shape errors, and the
 *     feedback text when an answer came back in the wrong shape.
 *     Null until they exist.
 *
 * The publishable boundary: a log line must never carry free-form
 * content or replacement code inline. The full prompt and the full
 * answer are references; the prose is a reference; and the fields,
 * errors, and feedback are sanitized so only small safe values
 * (numbers, booleans, short strings, small objects of those) are
 * inlined. Anything larger — a long string, a block of code, a big
 * object — is replaced with a reference to the response file,
 * which holds the full content. A reader resolves the reference
 * to see the content; the log line itself stays small and safe
 * to publish.
 *
 * The separate mind-calls/ files stay as the live working protocol
 * during a run (mind.js reads and writes them); this module only
 * records what happened, it does not replace the files the adapter
 * reads and writes. A run's log is append-only: an invalid answer
 * appends an 'invalid' event and a later valid answer appends an
 * 'answered' event for the same call — the record is the sequence,
 * and reading it back merges the events into one entry per call.
 * Re-reading an already-answered call appends nothing: when the
 * same answer (same response reference) is already logged as
 * answered, the write is skipped, so a restart does not duplicate
 * the entry.
 *
 * Plain node, no dependencies beyond the built-ins.
 */
'use strict';

var crypto = require('node:crypto');
var fs = require('node:fs');
var path = require('node:path');

var RunLog = require('./logRunEvent.js');

var RUN_LOG_FILENAME = 'run-log.jsonl';

/* Builds a reference to a file inside the run folder: the relative
 * path plus a SHA-256 of the file's exact bytes and its size, so the
 * reference identifies the content without copying it. When the
 * file does not exist yet, the hash and size are null. */
function referenceFor(runDir, relativePath) {
  var ref = { kind: 'artifact', path: relativePath, sha256: null, bytes: null };
  try {
    var fullPath = path.join(runDir, relativePath);
    var content = fs.readFileSync(fullPath);
    ref.sha256 = crypto.createHash('sha256').update(content).digest('hex');
    ref.bytes = content.length;
  } catch (err) {
    /* the file is not there yet — the reference names it anyway */
  }
  return ref;
}

/* The publishable boundary: a string longer than this is never
 * inlined in a log line — it goes behind a reference instead.
 * Free-form content (the prose, a block of replacement code, a
 * long explanation) is always longer than this; small safe values
 * (a score, a verdict, a count, a short label) are always shorter.
 * Length alone is not the whole rule, though: a short string can
 * still be code or private content, so known payload fields are
 * always references regardless of length (see PAYLOAD_FIELD_NAMES).
 * And limiting single strings is not enough on its own: a large
 * collection of short strings is still a large payload, so a
 * collection whose serialized size passes the byte budget below
 * is a reference as a whole (see MAX_INLINE_JSON_BYTES). */
var MAX_INLINE_STRING_CHARS = 200;

/* A sanitized array or object whose JSON form is larger than
 * this is a reference as a whole, not inline. Without an
 * aggregate budget, a long list of short strings (twenty thousand
 * findings, each under the string limit) would still copy hundreds
 * of kilobytes into the log line. */
var MAX_INLINE_JSON_BYTES = 4096;

/* Field names that always carry a free-form payload — replacement
 * code, a patch, prose, a body of text — and so are always a
 * reference in the log, whatever their length. Length does not
 * distinguish a safe label from code or private content, so these
 * never go inline. Anything else is judged by the length rule. */
var PAYLOAD_FIELD_NAMES = ['replacement', 'patch', 'code', 'prose', 'text', 'content', 'body', 'diff', 'source'];

/* Sanitizes a value for the log line: keeps small safe values
 * inline and replaces anything large or free-form with a
 * reference to the response file, which holds the full content.
 * Numbers, booleans, and null pass through. A string passes
 * through only when it is short and is not under a payload field
 * name; a longer string, or any string under a payload field
 * name, becomes a reference. Arrays and objects are sanitized
 * element by element (so a scores object of small numbers stays
 * inline, while a code block inside it becomes a reference).
 * An object claiming to be an artifact reference is rebuilt
 * from its four allowed parts only — a response-supplied object
 * is never passed through unchanged, so extra properties (a
 * 'text' field carrying a payload) cannot smuggle content in.
 * Anything else becomes a reference. The shape is preserved —
 * only the large or payload values are swapped for references —
 * so a reader still sees which fields exist and can resolve the
 * reference for the rest. */
function sanitizeForLog(value, responseRef) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    if (value.length <= MAX_INLINE_STRING_CHARS) return value;
    return responseRef;
  }
  if (Array.isArray(value)) {
    var arr = value.map(function (item) { return sanitizeForLog(item, responseRef); });
    /* Aggregate budget: a long list of short strings is still a
     * large payload, so the whole collection becomes a reference
     * when its serialized size passes the budget. */
    if (JSON.stringify(arr).length > MAX_INLINE_JSON_BYTES) return responseRef;
    return arr;
  }
  if (typeof value === 'object') {
    if (value.kind === 'artifact') {
      /* A model-supplied artifact claim is never trusted: the
       * path and fingerprint in it come from the model, and a
       * fabricated claim with a long path survives inline (the
       * branch returns before the size check). Use the trusted
       * response reference for this call instead — the reference
       * the system built for the response file that holds the
       * full answer — and drop the model's claim entirely. */
      return responseRef;
    }
    var out = {};
    Object.keys(value).forEach(function (key) {
      if (PAYLOAD_FIELD_NAMES.indexOf(key) !== -1) {
        out[key] = responseRef;
      } else {
        out[key] = sanitizeForLog(value[key], responseRef);
      }
    });
    /* Aggregate budget, as for arrays: a wide object of short
     * values is still a large payload when taken together. */
    if (JSON.stringify(out).length > MAX_INLINE_JSON_BYTES) return responseRef;
    return out;
  }
  return responseRef;
}

/* Reads the run's log back as parsed events, in file order. A
 * missing or unreadable log reads as no events; a corrupt line is
 * skipped, never fatal — the log must not break a run. */
function readRunLogEvents(runDir) {
  var logPath = path.join(runDir, RUN_LOG_FILENAME);
  try {
    var text = fs.readFileSync(logPath, 'utf8');
    var events = [];
    text.split('\n').forEach(function (line) {
      if (line.trim().length === 0) return;
      try { events.push(JSON.parse(line)); } catch (err) { /* skip the bad line */ }
    });
    return events;
  } catch (err) {
    return [];
  }
}

/* Merges a call's events into one entry, in the order they were
 * logged: the issued event opens the entry, and each later event
 * fills in what it knows, keeping the earliest time the call was
 * made and the latest answer. Fields a later event does not carry
 * (null) never overwrite what an earlier event recorded — so the
 * errors and feedback from an invalid attempt survive the valid
 * answer that follows. Returns null when the call was never logged. */
function mergeEntry(events, callId) {
  var entry = null;
  events.forEach(function (event) {
    if (!event || !event.call || event.call.callId !== callId) return;
    var call = event.call;
    if (!entry) {
      entry = {
        callId: callId,
        stage: call.stage || null,
        agent: call.agent || null,
        schema: call.schema || null,
        issuedAt: call.issuedAt || null,
        answeredAt: call.answeredAt || null,
        attempts: call.attempts === undefined ? 0 : call.attempts,
        status: call.status || 'awaiting',
        request: call.request || null,
        response: call.response || null,
        fields: call.fields || null,
        prose: call.prose || null,
        errors: call.errors || null,
        feedback: call.feedback || null
      };
      return;
    }
    if (call.stage) entry.stage = call.stage;
    if (call.agent) entry.agent = call.agent;
    if (call.schema) entry.schema = call.schema;
    if (call.issuedAt && !entry.issuedAt) entry.issuedAt = call.issuedAt;
    if (call.answeredAt) entry.answeredAt = call.answeredAt;
    if (call.attempts !== undefined) entry.attempts = call.attempts;
    if (call.status) entry.status = call.status;
    if (call.request) entry.request = call.request;
    if (call.response) entry.response = call.response;
    if (call.fields) entry.fields = call.fields;
    if (call.prose) entry.prose = call.prose;
    if (call.errors) entry.errors = call.errors;
    if (call.feedback) entry.feedback = call.feedback;
  });
  return entry;
}

/* Reads the run's mind-call log back: the merged entry for every
 * call, in the order the calls were first made. */
function readLog(runDir) {
  var events = readRunLogEvents(runDir);
  var order = [];
  var seen = {};
  events.forEach(function (event) {
    if (!event || !event.call || !event.call.callId) return;
    if (!seen[event.call.callId]) {
      seen[event.call.callId] = true;
      order.push(event.call.callId);
    }
  });
  var calls = order.map(function (callId) { return mergeEntry(events, callId); })
    .filter(function (entry) { return entry !== null; });
  return { runId: RunLog.readRunId(runDir), calls: calls };
}

/* Reads one call's merged entry, or null when the call was never logged. */
function readEntry(runDir, callId) {
  return mergeEntry(readRunLogEvents(runDir), callId);
}

/* Records that a call was made: appends one 'mind-call-issued'
 * event to the run log, carrying the call's name, stage, agent,
 * schema, the time it was made, and a reference to the request
 * file (never the full prompt). `issued` carries { stage, agent,
 * schema, result } where result is 'written' or 'already-answered'.
 * Returns the merged entry for the call. */
function recordIssued(runDir, callId, issued) {
  var fields = issued || {};
  /* An already-answered call stays answered: a resume re-issues
   * the request for a call whose answer is already filed, but the
   * re-issue must not append an 'awaiting' event — that would
   * overwrite the merged entry's terminal state (status back to
   * 'awaiting', tries back to 0), and a later re-read would then
   * bypass the answered deduplication and log the same answer a
   * second time with a new answeredAt. No new issue is recorded. */
  var existing = readEntry(runDir, callId);
  if (existing && existing.status === 'answered') {
    return existing;
  }
  var issuedAt = new Date().toISOString();
  var call = {
    callId: callId,
    schema: fields.schema || null,
    stage: fields.stage || null,
    agent: fields.agent || null,
    issuedAt: issuedAt,
    answeredAt: null,
    attempts: 0,
    status: 'awaiting',
    request: referenceFor(runDir, path.join('mind-calls', callId + '.request.md')),
    response: null,
    fields: null,
    prose: null,
    errors: null,
    feedback: null
  };
  RunLog.logRunEvent(runDir, {
    agent: fields.agent || 'shared',
    stage: fields.stage || 'unknown-stage',
    event: 'mind-call-issued',
    inputs: ['callId: ' + callId, 'schema: ' + (fields.schema || 'unknown')],
    outputs: ['mind-calls/' + callId + '.request.md'],
    outcome: fields.result || 'written',
    detail: 'Mind call "' + callId + '" filed with schema "' + (fields.schema || 'unknown') + '" (' + (fields.result || 'written') + ').',
    call: call
  });
  return readEntry(runDir, callId);
}

/* Records an answer read for a call: appends one event to the run
 * log — 'mind-call-answered', 'mind-call-invalid', or
 * 'mind-call-failed' — carrying the call's name, stage, agent,
 * schema, the tries, the outcome, a reference to the response file
 * (never the full answer), and the small structured data inline
 * (the machine-read fields, prose, errors, feedback text).
 * `answer` carries { response, fields, prose, attempts, status,
 * errors, feedback, stage, agent, issuedAt }. When the call is
 * already logged as answered with the same response reference, the
 * write is skipped — re-reading an answered call leaves the log
 * alone. Returns the merged entry for the call, or null when the
 * call was never issued. */
function recordAnswer(runDir, callId, answer) {
  var fields = answer || {};
  var existing = readEntry(runDir, callId);
  if (!existing) return null;

  var responseRef = referenceFor(runDir, path.join('mind-calls', callId + '.response.md'));
  if (existing.status === 'answered' && existing.response && responseRef.sha256 &&
      existing.response.sha256 === responseRef.sha256) {
    return existing;
  }

  var status = fields.status || 'answered';
  var eventName = status === 'answered' ? 'mind-call-answered'
    : status === 'invalid' ? 'mind-call-invalid'
    : status === 'failed' ? 'mind-call-failed' : 'mind-call-' + status;
  /* The publishable boundary: the prose is free-form content, so
   * it is always a reference (never the text); the fields are
   * sanitized so only small safe values are inlined and anything
   * large or free-form becomes a reference to the response file,
   * which holds the full content. The errors and the feedback stay
   * inline as before: they are short diagnostic messages (the
   * shape errors and the note telling the model what to fix), not
   * document or code payloads. */
  var call = {
    callId: callId,
    schema: existing.schema,
    stage: fields.stage || existing.stage || null,
    agent: fields.agent || existing.agent || null,
    issuedAt: existing.issuedAt || fields.issuedAt || null,
    answeredAt: status === 'answered' ? new Date().toISOString() : existing.answeredAt || null,
    attempts: fields.attempts === undefined ? existing.attempts : fields.attempts,
    status: status,
    request: existing.request,
    response: responseRef,
    fields: fields.fields === undefined ? null : sanitizeForLog(fields.fields, responseRef),
    prose: fields.prose === undefined || fields.prose === null ? null : responseRef,
    errors: fields.errors === undefined ? null : fields.errors,
    feedback: fields.feedback === undefined ? null : fields.feedback
  };
  var outputs = [];
  if (call.fields) outputs = Object.keys(call.fields);
  if (call.errors) outputs = call.errors;
  RunLog.logRunEvent(runDir, {
    agent: call.agent || 'shared',
    stage: call.stage || 'unknown-stage',
    event: eventName,
    inputs: ['callId: ' + callId],
    outputs: outputs,
    outcome: status === 'answered' ? 'ok' : status,
    detail: status === 'answered'
      ? 'Mind call "' + callId + '" answered with a valid "' + (existing.schema || 'unknown') + '" shape.'
      : 'Mind call "' + callId + '" answer failed shape validation: ' + ((call.errors || []).join('; ') || status) + '.',
    call: call
  });
  return readEntry(runDir, callId);
}

module.exports = {
  RUN_LOG_FILENAME: RUN_LOG_FILENAME,
  MAX_INLINE_STRING_CHARS: MAX_INLINE_STRING_CHARS,
  MAX_INLINE_JSON_BYTES: MAX_INLINE_JSON_BYTES,
  referenceFor: referenceFor,
  sanitizeForLog: sanitizeForLog,
  readRunLogEvents: readRunLogEvents,
  readLog: readLog,
  readEntry: readEntry,
  recordIssued: recordIssued,
  recordAnswer: recordAnswer
};
