/*
 * logRunEvent.js — the run's event log: every stage of both agents
 * records what it did here, so a run can be monitored while it happens
 * and triaged afterwards from one file.
 *
 * Each event is appended as one JSON line to <runDir>/run-log.jsonl
 * and mirrored to the console. An event is an object:
 *
 *   { timestamp, runId, agent, stage, event,
 *     inputs, outputs, outcome, detail }
 *
 *   timestamp — ISO time the event was recorded
 *   runId     — the run's identifier (from <runDir>/run-context.json
 *               when present, else the run folder's name)
 *   agent     — 'pm-agent' | 'builder-agent' | 'shared'
 *   stage     — the stage module's name (its file name, without .js)
 *   event     — a short event name: 'stage-started',
 *               'stage-completed', 'stage-skipped', 'fetch-performed',
 *               'mind-call-issued', 'file-written', 'test-run',
 *               'pull-request-created', ...
 *   inputs    — the files, IDs, or values that went into the step
 *   outputs   — the files, IDs, or values that came out of it
 *   outcome   — 'ok' | 'skipped' | 'awaiting' | 'failed' | a
 *               stage-specific outcome word
 *   detail    — a plain-language sentence a human can triage from
 *   call      — optional, for mind-call events: the call's content
 *               (callId, schema, stage, agent, timings, status, and
 *               either the structured fields/prose/errors or a
 *               reference to the exact request/response artifact).
 *               Large or sensitive payloads (the full prompt, the
 *               full answer, the source evidence) are logged as a
 *               reference — { kind: 'artifact', path, sha256, bytes }
 *               — never as full text in the log line. Small structured
 *               data (the machine-read fields, prose, errors, the
 *               feedback text) is logged inline.
 *
 * Plain node, no dependencies.
 */
'use strict';

var fs = require('node:fs');
var path = require('node:path');

/* Reads the run's identifier: the runId recorded in
 * <runDir>/run-context.json when the runner wrote one, else the run
 * folder's base name. Never throws — logging must not break a run. */
function readRunId(runDir) {
  try {
    var contextPath = path.join(runDir, 'run-context.json');
    if (fs.existsSync(contextPath)) {
      var context = JSON.parse(fs.readFileSync(contextPath, 'utf8'));
      if (context && typeof context.runId === 'string' && context.runId.length > 0) {
        return context.runId;
      }
    }
  } catch (err) {
    /* fall through to the folder name */
  }
  return path.basename(path.resolve(runDir));
}

/* Appends one event to <runDir>/run-log.jsonl and mirrors it to the
 * console. Missing fields are filled with empty defaults so every
 * line in the log carries the full shape. An optional `call` object
 * (mind-call content) is carried through unchanged. Returns the
 * event object that was written. */
function logRunEvent(runDir, eventFields) {
  var fields = eventFields || {};
  var event = {
    timestamp: new Date().toISOString(),
    runId: readRunId(runDir),
    agent: fields.agent || 'shared',
    stage: fields.stage || 'unknown-stage',
    event: fields.event || 'event',
    inputs: fields.inputs === undefined ? [] : fields.inputs,
    outputs: fields.outputs === undefined ? [] : fields.outputs,
    outcome: fields.outcome === undefined ? 'ok' : fields.outcome,
    detail: fields.detail || ''
  };
  if (fields.call !== undefined) event.call = fields.call;
  fs.mkdirSync(runDir, { recursive: true });
  var line = JSON.stringify(event);
  fs.appendFileSync(path.join(runDir, 'run-log.jsonl'), line + '\n');
  console.log(line);
  return event;
}

module.exports = {
  logRunEvent: logRunEvent,
  readRunId: readRunId
};
