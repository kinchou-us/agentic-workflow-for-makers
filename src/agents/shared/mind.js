/*
 * mind.js — the one door between the agents' machinery and their mind.
 *
 * Every thinking step in either agent is a mind call, and every mind
 * call goes through this module. The call is a small file protocol
 * inside the run folder:
 *
 *   <runDir>/mind-calls/<callId>.request.md   the prompt, written by
 *                                             the machinery (writeRequest)
 *   <runDir>/mind-calls/<callId>.meta.json    { callId, schema,
 *                                             attempts, status }
 *   <runDir>/mind-calls/<callId>.response.md  the mind's answer:
 *                                             a fenced ```json block of
 *                                             fields + prose outside it
 *   <runDir>/mind-calls/<callId>.feedback.md  written by the machinery
 *                                             when an answer's shape is
 *                                             wrong: what was expected,
 *                                             what was found
 *
 * Whoever (or whatever) supplies the mind only ever writes the
 * response file; they never touch the run's other files. That is what
 * makes the provider a setting rather than a design: staffed in-session
 * today, an HTTP API call later — the callers, the schemas, and the
 * run-folder layout do not change. Only the hand that writes
 * .response.md changes.
 *
 * Shape discipline (validate.js) is applied on every read, no matter
 * who supplied the answer: a malformed response is an event with a
 * feedback file and a bounded retry (MAX_INVALID_ATTEMPTS), never a
 * silent default and never a dead run at the first offence. A call
 * whose response is still invalid past the bound is marked 'failed'
 * in its meta and reported as such — the machinery decides; it does
 * not improvise a substitute answer.
 *
 * Resumability: a run is its folder. Re-issuing writeRequest for a
 * call whose valid response is already filed returns
 * { status: 'already-answered' } and leaves the filed work untouched;
 * re-issuing it for a call still in flight refreshes the request file
 * but preserves the meta, so the retry count survives a restart.
 *
 * The consolidated log: alongside the files, every call is recorded
 * as a structured event in the run's single log stream
 * (<runDir>/run-log.jsonl, mindCallLog.js) — one JSON object per
 * line, one line per event. Each event carries the call's name,
 * stage, agent, schema, timings, and outcome, plus a reference to
 * the exact request/response file (never the full prompt or answer)
 * and the small structured data inline (fields, prose, errors,
 * feedback). The files stay as the live working protocol; the log
 * is the consolidated record.
 *
 * Plain node, no dependencies.
 */
'use strict';

var fs = require('node:fs');
var path = require('node:path');

var MindCallLog = require('./mindCallLog.js');
var Validate = require('./validate.js');

/* An answer may be invalid at most this many times with feedback
 * before the call is declared failed: attempts 1..2 earn a feedback
 * file and another try; the read that pushes attempts past 2 fails
 * the call. */
var MAX_INVALID_ATTEMPTS = 2;

function pathsFor(runDir, callId) {
  var dir = path.join(runDir, 'mind-calls');
  return {
    dir: dir,
    request: path.join(dir, callId + '.request.md'),
    meta: path.join(dir, callId + '.meta.json'),
    response: path.join(dir, callId + '.response.md'),
    feedback: path.join(dir, callId + '.feedback.md')
  };
}

function writeMeta(metaPath, meta) {
  fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2) + '\n');
}

function readMeta(metaPath) {
  return JSON.parse(fs.readFileSync(metaPath, 'utf8'));
}

/* Files a mind call: writes the request (the prompt, verbatim — the
 * caller assembles it, including any format instructions) and, on
 * first issue, the meta. Always returns an object:
 * { status: 'written', path } or { status: 'already-answered', path }
 * when a valid response for this call is already on disk. (Return
 * shape unified Nov 4, 2026 — a bare path string here was a trap for
 * callers.) `context` is optional and carries { stage, agent } for
 * the consolidated log; when it is absent the log entry records them
 * as unknown. The meta carries the stage, agent, and time the call
 * was made, so the answer event can name them too. Filing the
 * request also records the call in the run log (mindCallLog.js). */
function writeRequest(runDir, callId, promptText, schemaName, context) {
  if (Validate.SCHEMA_NAMES.indexOf(schemaName) === -1) {
    throw new Error('unknown mind-call schema: ' + schemaName);
  }
  var p = pathsFor(runDir, callId);
  fs.mkdirSync(p.dir, { recursive: true });

  if (fs.existsSync(p.response)) {
    var existing = Validate.validateResponse(schemaName, fs.readFileSync(p.response, 'utf8'));
    if (existing.ok) {
      MindCallLog.recordIssued(runDir, callId, {
        stage: context && context.stage,
        agent: context && context.agent,
        schema: schemaName,
        request: promptText,
        result: 'already-answered'
      });
      return { status: 'already-answered', path: p.request };
    }
  }

  fs.writeFileSync(p.request, promptText);
  if (!fs.existsSync(p.meta)) {
    var meta = { callId: callId, schema: schemaName, attempts: 0, status: 'awaiting' };
    if (context && context.stage) meta.stage = context.stage;
    if (context && context.agent) meta.agent = context.agent;
    meta.issuedAt = new Date().toISOString();
    writeMeta(p.meta, meta);
  }
  MindCallLog.recordIssued(runDir, callId, {
    stage: context && context.stage,
    agent: context && context.agent,
    schema: schemaName,
    request: promptText,
    result: 'written'
  });
  return { status: 'written', path: p.request };
}

function feedbackText(callId, schemaName, errors, attempts) {
  var lines = [
    'Mind call "' + callId + '" — response shape feedback (attempt ' + attempts + ' of ' + (MAX_INVALID_ATTEMPTS + 1) + ')',
    '',
    'The response filed for this call does not match the "' + schemaName + '" shape. Nothing from it was used.',
    '',
    'Problems found:'
  ];
  errors.forEach(function (e) { lines.push('- ' + e); });
  lines.push('');
  lines.push('Fix the response file and file it again: the machine-read fields go in a single fenced ```json block; prose for humans goes outside the block.');
  return lines.join('\n') + '\n';
}

/* Reads a mind call's answer.
 *   { status: 'awaiting' }            no response filed yet
 *   { status: 'ok', fields, prose }   the answer matches its schema;
 *                                     the meta is marked 'answered'
 *   { status: 'invalid', errors }     shape errors; attempts counted,
 *                                     a feedback file written (while
 *                                     attempts stay within the bound)
 *   { status: 'failed', errors }      the bound is passed; the meta
 *                                     is marked 'failed'
 * A valid answer is honoured whenever it is filed — even after a
 * 'failed' mark — because the bound exists to stop endless retries,
 * not to refuse a correct answer that arrives late. */
function readResponse(runDir, callId) {
  var p = pathsFor(runDir, callId);
  if (!fs.existsSync(p.response)) return { status: 'awaiting' };
  if (!fs.existsSync(p.meta)) {
    throw new Error('mind call "' + callId + '" has a response file but no meta file in ' + p.dir);
  }

  var meta = readMeta(p.meta);
  var responseText = fs.readFileSync(p.response, 'utf8');
  var result = Validate.validateResponse(meta.schema, responseText);

  if (result.ok) {
    meta.status = 'answered';
    writeMeta(p.meta, meta);
    MindCallLog.recordAnswer(runDir, callId, {
      response: responseText,
      fields: result.fields,
      prose: result.prose,
      attempts: meta.attempts || 0,
      status: 'answered',
      errors: null,
      feedback: null,
      stage: meta.stage,
      agent: meta.agent,
      issuedAt: meta.issuedAt
    });
    return { status: 'ok', fields: result.fields, prose: result.prose };
  }

  meta.attempts = (meta.attempts || 0) + 1;
  if (meta.attempts <= MAX_INVALID_ATTEMPTS) {
    writeMeta(p.meta, meta);
    var feedback = feedbackText(callId, meta.schema, result.errors, meta.attempts);
    fs.writeFileSync(p.feedback, feedback);
    MindCallLog.recordAnswer(runDir, callId, {
      response: responseText,
      attempts: meta.attempts,
      status: 'invalid',
      errors: result.errors,
      feedback: feedback,
      stage: meta.stage,
      agent: meta.agent,
      issuedAt: meta.issuedAt
    });
    return { status: 'invalid', errors: result.errors };
  }

  meta.status = 'failed';
  writeMeta(p.meta, meta);
  MindCallLog.recordAnswer(runDir, callId, {
    response: responseText,
    attempts: meta.attempts,
    status: 'failed',
    errors: result.errors,
    feedback: null,
    stage: meta.stage,
    agent: meta.agent,
    issuedAt: meta.issuedAt
  });
  return { status: 'failed', errors: result.errors };
}

module.exports = {
  MAX_INVALID_ATTEMPTS: MAX_INVALID_ATTEMPTS,
  writeRequest: writeRequest,
  readResponse: readResponse
};
