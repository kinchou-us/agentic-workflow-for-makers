/*
 * run-tests.js — automated tests for the mind-call adapter (mind.js)
 * and the response-shape validator (validate.js).
 *
 * Plain node, node:assert only — no framework, no npm installs.
 * Each test stages a throwaway run folder under the OS temp dir and
 * plays both sides of the protocol: the machinery (writeRequest /
 * readResponse) and the mind (a hand-written .response.md file).
 * The rules under test:
 *
 *   (a) a well-shaped seat-scores answer is read back as fields + prose
 *   (b) an out-of-range score is invalid, with the error naming the
 *       field, the expectation, and the found value
 *   (c) an answer with no json block is invalid
 *   (d) an invalid answer earns a feedback file naming the failing field
 *   (e) invalid answers past the retry bound fail the call
 *   (f) writeRequest is resumable: a call with a valid answer already
 *       filed reports 'already-answered' instead of re-issuing
 *   (g) with no answer filed, readResponse reports 'awaiting'
 *   (h) a second schema (assessment) validates by the same door
 *   (i) a seat-scores answer without the slot-by-slot match judgment
 *       is invalid, with the error naming the missing field
 *   (j) the re-check schema (P-021): a clean verdict validates; an
 *       objection with a bad kind does not; verdict and objections
 *       must agree (clean carries none, objections names at least one)
 *   (k) the consolidated log: one answered call lands in
 *       run-log.jsonl with its call name, stage, agent, schema,
 *       a reference to the request and to the response (never the
 *       full text), the fields, and outcome — and no separate
 *       mind-call-log.json is written
 *   (l) the log holds the full loop: several calls give one entry
 *       each, in the order made, each with a request/response
 *       reference + fields — while the separate mind-calls/ files
 *       still exist as the live working protocol
 *   (m) an invalid answer is recorded in the log (invalid, errors,
 *       feedback text, tries counted) and a later valid answer
 *       updates the same entry — no second entry is made
 *   (n) re-reading an already-answered call leaves the log alone:
 *       no duplicate event, no change
 *   (o) a resume re-issue of an answered call logs nothing new:
 *       still one answered event, and the recorded completion time
 *       stays the original
 *
 * Run:  node tests/run-tests.js     (from src/agents/shared/)
 */
'use strict';

const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const Mind = require('../mind.js');
const MindCallLog = require('../mindCallLog.js');
const Validate = require('../validate.js');

/* ---------- fixtures ---------- */
const RUN_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mind-calls-test-'));

function responseFile(callId, contents) {
  fs.writeFileSync(path.join(RUN_DIR, 'mind-calls', callId + '.response.md'), contents);
}

function metaOf(callId) {
  return JSON.parse(fs.readFileSync(path.join(RUN_DIR, 'mind-calls', callId + '.meta.json'), 'utf8'));
}

function sha256Of(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}


function seatScoresResponse(scoreOverrides) {
  const scores = {
    'Problem clarity': 5,
    'Accuracy & traceability': 4,
    'Prioritization logic': 5,
    'Measurable success': 4
  };
  Object.assign(scores, scoreOverrides || {});
  const fields = {
    pregate_top: 'the same problem the package names',
    pregate_runner_up: 'a neighbouring problem, set aside',
    pregate_top_slots: {
      sufferer: 'the customer',
      moment: 'the number is wrong in the meeting',
      cause: 'two definitions share one name'
    },
    pregate_package_slots: {
      sufferer: 'the customer',
      moment: 'the number is wrong in the meeting',
      cause: 'two definitions share one name'
    },
    pregate_matches_declared: true,
    pregate_match_reason: 'same on all three slots: sufferer, moment, and cause',
    scores: scores,
    reasons: {
      'Problem clarity': 'the problem is stated in one sentence a stranger could repeat',
      'Accuracy & traceability': 'every figure traces to a frozen source',
      'Prioritization logic': 'the order follows the customer\u2019s own order',
      'Measurable success': 'each measure has a current value and a target'
    },
    citations: ['the standard: veto dimensions carry a floor of 4', 'the standard: the pass mark is 15 of 20']
  };
  return 'My reading of the package, in the open.\n\n```json\n' + JSON.stringify(fields, null, 2) + '\n```\n';
}

/* ---------- tiny harness ---------- */
let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('ok   - ' + name);
  } catch (err) {
    failed++;
    console.log('FAIL - ' + name);
    console.log('       ' + String(err && err.message).split('\n').join('\n       '));
  }
}

/* ---------- (a) a valid seat-scores answer ---------- */
test('(a) a valid seat-scores response returns ok with fields and prose', function () {
  const issued = Mind.writeRequest(RUN_DIR, 'seat-a', 'Score this package.', 'seat-scores');
  assert.strictEqual(issued.status, 'written');
  assert.ok(issued.path.endsWith('seat-a.request.md'));
  responseFile('seat-a', seatScoresResponse());
  const result = Mind.readResponse(RUN_DIR, 'seat-a');
  assert.strictEqual(result.status, 'ok');
  assert.strictEqual(result.fields.scores['Problem clarity'], 5);
  assert.strictEqual(result.fields.scores['Accuracy & traceability'], 4);
  assert.deepStrictEqual(result.fields.citations.length, 2);
  assert.ok(result.prose.indexOf('My reading of the package') !== -1, 'prose outside the block was not returned');
  assert.strictEqual(metaOf('seat-a').status, 'answered');
});

/* ---------- (b) an out-of-range score ---------- */
test('(b) a score of 9 is invalid and the error names the field, the range, and the value', function () {
  Mind.writeRequest(RUN_DIR, 'seat-b', 'Score this package.', 'seat-scores');
  responseFile('seat-b', seatScoresResponse({ 'Accuracy & traceability': 9 }));
  const result = Mind.readResponse(RUN_DIR, 'seat-b');
  assert.strictEqual(result.status, 'invalid');
  assert.ok(
    result.errors.some(function (e) { return e === 'scores.Accuracy & traceability: expected integer 1..5, found 9'; }),
    'no error names the failing score precisely: ' + JSON.stringify(result.errors));
});

/* ---------- (c) no json block ---------- */
test('(c) a response with prose but no json block is invalid', function () {
  Mind.writeRequest(RUN_DIR, 'seat-c', 'Score this package.', 'seat-scores');
  responseFile('seat-c', 'It all looks fine to me — full marks, ship it.\n');
  const result = Mind.readResponse(RUN_DIR, 'seat-c');
  assert.strictEqual(result.status, 'invalid');
  assert.ok(result.errors[0].indexOf('json block') !== -1, 'error does not name the missing block: ' + result.errors[0]);
});

/* ---------- (d) feedback file ---------- */
test('(d) an invalid answer writes a feedback file naming the failing field', function () {
  Mind.writeRequest(RUN_DIR, 'seat-d', 'Score this package.', 'seat-scores');
  responseFile('seat-d', seatScoresResponse({ 'Measurable success': 'high' }));
  const result = Mind.readResponse(RUN_DIR, 'seat-d');
  assert.strictEqual(result.status, 'invalid');
  const feedback = fs.readFileSync(path.join(RUN_DIR, 'mind-calls', 'seat-d.feedback.md'), 'utf8');
  assert.ok(feedback.indexOf('scores.Measurable success') !== -1, 'feedback omits the failing field:\n' + feedback);
  assert.ok(feedback.indexOf("found 'high'") !== -1, 'feedback omits the found value:\n' + feedback);
  assert.strictEqual(metaOf('seat-d').attempts, 1);
});

/* ---------- (e) the retry bound ---------- */
test('(e) a third invalid read fails the call and marks the meta failed', function () {
  Mind.writeRequest(RUN_DIR, 'seat-e', 'Score this package.', 'seat-scores');
  responseFile('seat-e', seatScoresResponse({ 'Problem clarity': 0 }));
  assert.strictEqual(Mind.readResponse(RUN_DIR, 'seat-e').status, 'invalid');
  assert.strictEqual(Mind.readResponse(RUN_DIR, 'seat-e').status, 'invalid');
  const third = Mind.readResponse(RUN_DIR, 'seat-e');
  assert.strictEqual(third.status, 'failed');
  assert.ok(third.errors.length > 0);
  assert.strictEqual(metaOf('seat-e').status, 'failed');
  assert.strictEqual(metaOf('seat-e').attempts, 3);
});

/* ---------- (f) resumability ---------- */
test('(f) writeRequest over a valid filed answer returns already-answered', function () {
  Mind.writeRequest(RUN_DIR, 'seat-f', 'Score this package.', 'seat-scores');
  responseFile('seat-f', seatScoresResponse());
  const again = Mind.writeRequest(RUN_DIR, 'seat-f', 'Score this package.', 'seat-scores');
  assert.strictEqual(again.status, 'already-answered');
  assert.ok(again.path.endsWith('seat-f.request.md'));
});

/* ---------- (g) awaiting ---------- */
test('(g) readResponse before any answer is filed reports awaiting', function () {
  Mind.writeRequest(RUN_DIR, 'seat-g', 'Score this package.', 'seat-scores');
  assert.deepStrictEqual(Mind.readResponse(RUN_DIR, 'seat-g'), { status: 'awaiting' });
});

/* ---------- (h) a second schema through the same door ---------- */
test('(h) a valid assessment validates; a bad verdict enum does not', function () {
  assert.ok(Validate.SCHEMA_NAMES.indexOf('assessment') !== -1);
  Mind.writeRequest(RUN_DIR, 'assess-h', 'Assess this package.', 'assessment');
  responseFile('assess-h',
    '```json\n' + JSON.stringify({
      verdict: 'yellow',
      findings: ['one requirement has no test surface yet'],
      costs: 'two engineer-weeks',
      phasing: 'definitions first, warnings second'
    }) + '\n```\n');
  assert.strictEqual(Mind.readResponse(RUN_DIR, 'assess-h').status, 'ok');

  Mind.writeRequest(RUN_DIR, 'assess-h2', 'Assess this package.', 'assessment');
  responseFile('assess-h2',
    '```json\n' + JSON.stringify({
      verdict: 'purple', findings: [], costs: 'none', phasing: 'none'
    }) + '\n```\n');
  const bad = Mind.readResponse(RUN_DIR, 'assess-h2');
  assert.strictEqual(bad.status, 'invalid');
  assert.ok(bad.errors.some(function (e) { return e.indexOf('verdict') === 0; }),
    'no error names the verdict field: ' + JSON.stringify(bad.errors));
});

/* ---------- (i) the slot-by-slot match judgment is required ---------- */
test('(i) a seat-scores answer without pregate_matches_declared is invalid and the error names the field', function () {
  const fields = JSON.parse(
    seatScoresResponse().match(/```json\n([\s\S]*?)\n```/)[1]
  );
  delete fields.pregate_matches_declared;
  Mind.writeRequest(RUN_DIR, 'seat-i', 'Score this package.', 'seat-scores');
  responseFile('seat-i',
    'My reading of the package, in the open.\n\n```json\n' + JSON.stringify(fields, null, 2) + '\n```\n');
  const result = Mind.readResponse(RUN_DIR, 'seat-i');
  assert.strictEqual(result.status, 'invalid');
  assert.ok(
    result.errors.some(function (e) { return e.indexOf('pregate_matches_declared') === 0; }),
    'no error names the missing match verdict: ' + JSON.stringify(result.errors));
});

/* ---------- (j) the re-check schema (P-021) ---------- */
test('(j) a clean re-check validates; an objection with a bad kind does not; verdict and objections must agree', function () {
  assert.ok(Validate.SCHEMA_NAMES.indexOf('challenger-recheck') !== -1);

  Mind.writeRequest(RUN_DIR, 'recheck-j', 'Re-check these changes.', 'challenger-recheck');
  responseFile('recheck-j',
    '```json\n' + JSON.stringify({ verdict: 'clean', objections: [] }) + '\n```\n');
  assert.strictEqual(Mind.readResponse(RUN_DIR, 'recheck-j').status, 'ok');

  Mind.writeRequest(RUN_DIR, 'recheck-j2', 'Re-check these changes.', 'challenger-recheck');
  responseFile('recheck-j2',
    '```json\n' + JSON.stringify({
      verdict: 'objections',
      objections: [{
        id: 'ROBJ-1',
        text: 'The answer adds a monthly review the evidence never names.',
        basis: 'No review meeting appears anywhere in the frozen evidence.',
        kind: 'invention'
      }]
    }) + '\n```\n');
  assert.strictEqual(Mind.readResponse(RUN_DIR, 'recheck-j2').status, 'ok');

  Mind.writeRequest(RUN_DIR, 'recheck-j3', 'Re-check these changes.', 'challenger-recheck');
  responseFile('recheck-j3',
    '```json\n' + JSON.stringify({
      verdict: 'objections',
      objections: [{ id: 'ROBJ-1', text: 'x', basis: 'y', kind: 'suspicion' }]
    }) + '\n```\n');
  var badKind = Mind.readResponse(RUN_DIR, 'recheck-j3');
  assert.strictEqual(badKind.status, 'invalid');
  assert.ok(badKind.errors.some(function (e) { return e.indexOf('objections[0].kind') === 0; }),
    'no error names the bad kind: ' + JSON.stringify(badKind.errors));

  Mind.writeRequest(RUN_DIR, 'recheck-j4', 'Re-check these changes.', 'challenger-recheck');
  responseFile('recheck-j4',
    '```json\n' + JSON.stringify({ verdict: 'objections', objections: [] }) + '\n```\n');
  var emptyObjections = Mind.readResponse(RUN_DIR, 'recheck-j4');
  assert.strictEqual(emptyObjections.status, 'invalid');
  assert.ok(emptyObjections.errors.some(function (e) { return e.indexOf('objections:') === 0; }),
    'no error names the empty objections: ' + JSON.stringify(emptyObjections.errors));

  Mind.writeRequest(RUN_DIR, 'recheck-j5', 'Re-check these changes.', 'challenger-recheck');
  responseFile('recheck-j5',
    '```json\n' + JSON.stringify({
      verdict: 'clean',
      objections: [{ id: 'ROBJ-1', text: 'x', basis: 'y', kind: 'invention' }]
    }) + '\n```\n');
  var cleanWithObjections = Mind.readResponse(RUN_DIR, 'recheck-j5');
  assert.strictEqual(cleanWithObjections.status, 'invalid');
  assert.ok(cleanWithObjections.errors.some(function (e) { return e.indexOf('objections:') === 0; }),
    'no error names the clean-with-objections mismatch: ' + JSON.stringify(cleanWithObjections.errors));
});

/* ---------- (k) the consolidated log: one answered call ---------- */
test('(k) one answered call lands in run-log.jsonl with its name, stage, agent, schema, request/response references, fields, and outcome — and no mind-call-log.json is written', function () {
  var prompt = 'Score this package.';
  var answerText = seatScoresResponse();
  Mind.writeRequest(RUN_DIR, 'log-k', prompt, 'seat-scores', { stage: 'runScoringPanel', agent: 'pm-agent' });
  responseFile('log-k', answerText);
  assert.strictEqual(Mind.readResponse(RUN_DIR, 'log-k').status, 'ok');

  /* No separate call-log file: the content lives in run-log.jsonl. */
  assert.strictEqual(fs.existsSync(path.join(RUN_DIR, 'mind-call-log.json')), false, 'a separate mind-call-log.json was written');

  var log = MindCallLog.readLog(RUN_DIR);
  assert.ok(log && Array.isArray(log.calls), 'the log has a calls list');
  var entry = MindCallLog.readEntry(RUN_DIR, 'log-k');
  assert.ok(entry, 'no log entry for log-k');
  assert.strictEqual(entry.callId, 'log-k');
  assert.strictEqual(entry.stage, 'runScoringPanel');
  assert.strictEqual(entry.agent, 'pm-agent');
  assert.strictEqual(entry.schema, 'seat-scores');
  assert.strictEqual(entry.status, 'answered');
  assert.strictEqual(entry.attempts, 0);
  assert.ok(entry.fields && entry.fields.scores['Problem clarity'] === 5, 'the log entry does not carry the machine-read fields');
  assert.ok(entry.issuedAt && entry.answeredAt, 'the log entry does not carry both timestamps');

  /* The request and the response are references, never the full
   * text: each names the working file and pins its exact bytes. */
  assert.ok(entry.request && typeof entry.request === 'object', 'the log entry does not carry a request reference');
  assert.strictEqual(entry.request.kind, 'artifact');
  assert.strictEqual(entry.request.path, path.join('mind-calls', 'log-k.request.md'));
  assert.strictEqual(entry.request.sha256, sha256Of(path.join(RUN_DIR, 'mind-calls', 'log-k.request.md')), 'the request reference does not pin the request file');
  assert.ok(entry.request.bytes > 0, 'the request reference carries no size');
  assert.ok(entry.response && typeof entry.response === 'object', 'the log entry does not carry a response reference');
  assert.strictEqual(entry.response.kind, 'artifact');
  assert.strictEqual(entry.response.path, path.join('mind-calls', 'log-k.response.md'));
  assert.strictEqual(entry.response.sha256, sha256Of(path.join(RUN_DIR, 'mind-calls', 'log-k.response.md')), 'the response reference does not pin the response file');

  /* The log lines are JSON objects in run-log.jsonl, one per event. */
  var events = MindCallLog.readRunLogEvents(RUN_DIR).filter(function (e) { return e.call && e.call.callId === 'log-k'; });
  assert.ok(events.length >= 2, 'expected at least an issued and an answered event for log-k, found ' + events.length);
  events.forEach(function (e) {
    assert.ok(e.timestamp && e.runId && e.agent && e.stage && e.event, 'a log line is missing the standard fields');
  });
});

/* ---------- (l) the log holds the full loop ---------- */
test('(l) several calls give one log entry each, in the order made, each with a request/response reference + fields', function () {
  var made = ['log-l1', 'log-l2', 'log-l3'];
  made.forEach(function (callId, index) {
    Mind.writeRequest(RUN_DIR, callId, 'Score this package (' + index + ').', 'seat-scores', { stage: 'runScoringPanel', agent: 'pm-agent' });
    responseFile(callId, seatScoresResponse());
    assert.strictEqual(Mind.readResponse(RUN_DIR, callId).status, 'ok');
  });

  assert.strictEqual(fs.existsSync(path.join(RUN_DIR, 'mind-call-log.json')), false, 'a separate mind-call-log.json was written');

  var log = MindCallLog.readLog(RUN_DIR);
  var entries = log.calls.filter(function (e) { return made.indexOf(e.callId) !== -1; });
  assert.strictEqual(entries.length, 3, 'expected 3 log entries for the three calls, found ' + entries.length);
  assert.deepStrictEqual(entries.map(function (e) { return e.callId; }), made, 'the log entries are not in the order the calls were made');
  entries.forEach(function (entry) {
    assert.ok(entry.request && entry.request.kind === 'artifact', 'entry ' + entry.callId + ' does not carry a request reference');
    assert.strictEqual(entry.request.sha256, sha256Of(path.join(RUN_DIR, 'mind-calls', entry.callId + '.request.md')), 'entry ' + entry.callId + ' request reference does not pin its file');
    assert.ok(entry.response && entry.response.kind === 'artifact', 'entry ' + entry.callId + ' does not carry a response reference');
    assert.strictEqual(entry.response.sha256, sha256Of(path.join(RUN_DIR, 'mind-calls', entry.callId + '.response.md')), 'entry ' + entry.callId + ' response reference does not pin its file');
    assert.strictEqual(entry.status, 'answered');
    assert.ok(entry.fields && entry.fields.scores['Problem clarity'] === 5, 'entry ' + entry.callId + ' does not carry its fields');
  });

  /* The separate files still exist as the live working protocol: the
   * log consolidates the record, it does not replace the files the
   * adapter reads and writes during a run. */
  made.forEach(function (callId) {
    assert.ok(fs.existsSync(path.join(RUN_DIR, 'mind-calls', callId + '.request.md')), 'no live request file for ' + callId);
    assert.ok(fs.existsSync(path.join(RUN_DIR, 'mind-calls', callId + '.response.md')), 'no live response file for ' + callId);
    assert.ok(fs.existsSync(path.join(RUN_DIR, 'mind-calls', callId + '.meta.json')), 'no live meta file for ' + callId);
  });
});

/* ---------- (m) an invalid answer, then a valid one: one entry ---------- */
test('(m) an invalid answer is recorded in the log, and a later valid answer updates the same entry', function () {
  Mind.writeRequest(RUN_DIR, 'log-m', 'Score this package.', 'seat-scores', { stage: 'runScoringPanel', agent: 'pm-agent' });
  responseFile('log-m', '```json\n' + JSON.stringify({ 'Problem clarity': 9 }) + '\n```\n');
  var first = Mind.readResponse(RUN_DIR, 'log-m');
  assert.strictEqual(first.status, 'invalid');

  var logged = MindCallLog.readEntry(RUN_DIR, 'log-m');
  assert.strictEqual(logged.status, 'invalid');
  assert.strictEqual(logged.attempts, 1);
  assert.ok(Array.isArray(logged.errors) && logged.errors.length > 0, 'the log entry does not carry the shape errors');
  assert.ok(logged.feedback && logged.feedback.indexOf('log-m') !== -1, 'the log entry does not carry the feedback text');
  assert.ok(fs.existsSync(path.join(RUN_DIR, 'mind-calls', 'log-m.feedback.md')), 'no live feedback file for log-m');

  responseFile('log-m', seatScoresResponse());
  assert.strictEqual(Mind.readResponse(RUN_DIR, 'log-m').status, 'ok');

  var log = MindCallLog.readLog(RUN_DIR);
  var entries = log.calls.filter(function (e) { return e.callId === 'log-m'; });
  assert.strictEqual(entries.length, 1, 'the valid answer made a second log entry for log-m');
  assert.strictEqual(entries[0].status, 'answered');
  assert.strictEqual(entries[0].attempts, 1, 'the tries count was lost when the valid answer landed');
  assert.ok(entries[0].response && entries[0].response.kind === 'artifact', 'the entry does not carry a response reference');
  assert.strictEqual(entries[0].response.sha256, sha256Of(path.join(RUN_DIR, 'mind-calls', 'log-m.response.md')), 'the response reference does not pin the valid response file');
  assert.ok(entries[0].errors && entries[0].errors.length > 0, 'the errors from the invalid attempt were lost when the valid answer landed');
  assert.ok(entries[0].feedback && entries[0].feedback.indexOf('log-m') !== -1, 'the feedback from the invalid attempt was lost when the valid answer landed');
});

/* ---------- (n) re-reading an answered call leaves the log alone ---------- */
test('(n) re-reading an already-answered call leaves the log alone', function () {
  Mind.writeRequest(RUN_DIR, 'log-n', 'Score this package.', 'seat-scores', { stage: 'runScoringPanel', agent: 'pm-agent' });
  responseFile('log-n', seatScoresResponse());
  assert.strictEqual(Mind.readResponse(RUN_DIR, 'log-n').status, 'ok');
  var before = JSON.stringify(MindCallLog.readEntry(RUN_DIR, 'log-n'));
  var answeredEventsBefore = MindCallLog.readRunLogEvents(RUN_DIR).filter(function (e) { return e.call && e.call.callId === 'log-n' && e.event === 'mind-call-answered'; }).length;

  assert.strictEqual(Mind.readResponse(RUN_DIR, 'log-n').status, 'ok');
  var after = JSON.stringify(MindCallLog.readEntry(RUN_DIR, 'log-n'));
  assert.strictEqual(after, before, 're-reading the call changed its log entry');

  var count = MindCallLog.readLog(RUN_DIR).calls.filter(function (e) { return e.callId === 'log-n'; }).length;
  assert.strictEqual(count, 1, 're-reading the call duplicated its log entry');
  var answeredEventsAfter = MindCallLog.readRunLogEvents(RUN_DIR).filter(function (e) { return e.call && e.call.callId === 'log-n' && e.event === 'mind-call-answered'; }).length;
  assert.strictEqual(answeredEventsAfter, answeredEventsBefore, 're-reading the call appended another answered event');
});

/* ---------- (o) a resume re-issue does not disturb an answered call ---------- */
test('(o) re-issuing an already-answered call logs nothing new: one answered event, the original answeredAt', function () {
  Mind.writeRequest(RUN_DIR, 'log-o', 'Score this package.', 'seat-scores', { stage: 'runScoringPanel', agent: 'pm-agent' });
  responseFile('log-o', seatScoresResponse());
  assert.strictEqual(Mind.readResponse(RUN_DIR, 'log-o').status, 'ok');

  var first = MindCallLog.readEntry(RUN_DIR, 'log-o');
  assert.strictEqual(first.status, 'answered');
  var answeredAt = first.answeredAt;
  assert.ok(answeredAt, 'the log entry does not carry an answeredAt');
  var answeredEventsBefore = MindCallLog.readRunLogEvents(RUN_DIR).filter(function (e) { return e.call && e.call.callId === 'log-o' && e.event === 'mind-call-answered'; }).length;
  assert.strictEqual(answeredEventsBefore, 1, 'expected exactly one answered event before the resume, found ' + answeredEventsBefore);

  /* The resume: the machinery invokes the call again for a seat
   * that already answered. writeRequest reports already-answered
   * and the answer is read again — but the log must not gain a
   * second answered event, and the recorded completion time must
   * stay the original. */
  var again = Mind.writeRequest(RUN_DIR, 'log-o', 'Score this package.', 'seat-scores', { stage: 'runScoringPanel', agent: 'pm-agent' });
  assert.strictEqual(again.status, 'already-answered');
  assert.strictEqual(Mind.readResponse(RUN_DIR, 'log-o').status, 'ok');

  var after = MindCallLog.readEntry(RUN_DIR, 'log-o');
  assert.strictEqual(after.status, 'answered');
  assert.strictEqual(after.answeredAt, answeredAt, 'the resume moved the recorded completion time');
  assert.strictEqual(after.attempts, 0, 'the resume reset the tries count');
  var answeredEventsAfter = MindCallLog.readRunLogEvents(RUN_DIR).filter(function (e) { return e.call && e.call.callId === 'log-o' && e.event === 'mind-call-answered'; }).length;
  assert.strictEqual(answeredEventsAfter, 1, 'the resume logged the same answer a second time');
});

/* ---------- (p) the publishable boundary: free-form content stays behind references ---------- */
test('(p) a marker in the prose and in a large field never reaches the published log lines', function () {
  var proseMarker = 'MARKER-PROSE-7f3a9c1e';
  var fieldMarker = 'MARKER-FIELD-7f3a9c1e';
  Mind.writeRequest(RUN_DIR, 'log-p', 'Score this package.', 'seat-scores', { stage: 'runScoringPanel', agent: 'pm-agent' });
  responseFile('log-p', seatScoresResponse());
  /* Record an answer whose prose is the full package text and
   * whose fields carry a block of replacement code — both carrying
   * a marker string. The log must never carry either marker inline. */
  var answer = MindCallLog.recordAnswer(RUN_DIR, 'log-p', {
    fields: { scores: { 'Problem clarity': 5 }, replacement: fieldMarker + '\n' + 'function fixed() { return 1; }\n'.repeat(40) },
    prose: proseMarker + '\n' + 'The customer intent package, in full, is ...\n'.repeat(40),
    attempts: 0,
    status: 'answered',
    errors: null,
    feedback: null,
    stage: 'runScoringPanel',
    agent: 'pm-agent'
  });
  assert.ok(answer, 'no log entry for log-p');
  assert.strictEqual(answer.status, 'answered');

  /* The small safe field stays inline; the large field and the
   * prose are references, never the text. */
  assert.strictEqual(answer.fields.scores['Problem clarity'], 5, 'the small safe field did not stay inline');
  assert.ok(answer.fields.replacement && answer.fields.replacement.kind === 'artifact', 'the large field was inlined instead of referenced');
  assert.ok(answer.prose && answer.prose.kind === 'artifact', 'the prose was inlined instead of referenced');

  /* The publishable output — the serialized log lines for this
   * call — must not contain either marker anywhere. */
  var lines = MindCallLog.readRunLogEvents(RUN_DIR)
    .filter(function (e) { return e.call && e.call.callId === 'log-p'; })
    .map(function (e) { return JSON.stringify(e); })
    .join('\n');
  assert.strictEqual(lines.indexOf(proseMarker), -1, 'the prose marker leaked into the published log lines');
  assert.strictEqual(lines.indexOf(fieldMarker), -1, 'the field marker leaked into the published log lines');
});

/* ---------- (q) short replacement code is a reference, whatever its length ---------- */
test('(q) a short replacement (code under the length limit) is still a reference, never inline', function () {
  var codeMarker = 'MARKER-SHORT-CODE-7f3a9c1e';
  Mind.writeRequest(RUN_DIR, 'log-q', 'Score this package.', 'seat-scores', { stage: 'runScoringPanel', agent: 'pm-agent' });
  responseFile('log-q', seatScoresResponse());
  /* A short replacement — well under the 200-character inline
   * limit — that is still code. Length does not make code safe. */
  var answer = MindCallLog.recordAnswer(RUN_DIR, 'log-q', {
    fields: { scores: { 'Problem clarity': 5 }, replacement: 'const customerToken = "' + codeMarker + '";' },
    prose: 'short prose',
    attempts: 0,
    status: 'answered',
    errors: null,
    feedback: null,
    stage: 'runScoringPanel',
    agent: 'pm-agent'
  });
  assert.ok(answer, 'no log entry for log-q');
  assert.ok(answer.fields.replacement && answer.fields.replacement.kind === 'artifact', 'the short replacement was inlined instead of referenced');
  assert.strictEqual(answer.fields.scores['Problem clarity'], 5, 'the small safe field did not stay inline');

  var lines = MindCallLog.readRunLogEvents(RUN_DIR)
    .filter(function (e) { return e.call && e.call.callId === 'log-q'; })
    .map(function (e) { return JSON.stringify(e); })
    .join('\n');
  assert.strictEqual(lines.indexOf(codeMarker), -1, 'the short code marker leaked into the published log lines');
});

/* ---------- (r) a response-supplied artifact claim is replaced by the trusted reference ---------- */
test('(r) an object claiming kind artifact with an extra payload property is replaced by the trusted reference', function () {
  var smuggledMarker = 'MARKER-SMUGGLED-7f3a9c1e';
  Mind.writeRequest(RUN_DIR, 'log-r', 'Score this package.', 'seat-scores', { stage: 'runScoringPanel', agent: 'pm-agent' });
  responseFile('log-r', seatScoresResponse());
  /* A response-supplied object that claims to be an artifact
   * reference but smuggles a large payload in an extra property.
   * Nothing in the claim is trusted, so the whole claim is
   * replaced by the trusted response reference for this call. */
  var answer = MindCallLog.recordAnswer(RUN_DIR, 'log-r', {
    fields: { scores: { 'Problem clarity': 5 }, note: { kind: 'artifact', path: 'mind-calls/log-r.response.md', sha256: 'abc', bytes: 10, text: smuggledMarker + ' ' + 'x'.repeat(20000) } },
    prose: 'short prose',
    attempts: 0,
    status: 'answered',
    errors: null,
    feedback: null,
    stage: 'runScoringPanel',
    agent: 'pm-agent'
  });
  assert.ok(answer, 'no log entry for log-r');
  assert.ok(answer.fields.note && answer.fields.note.kind === 'artifact', 'the note is not an artifact reference');
  assert.strictEqual(answer.fields.note.path, 'mind-calls/log-r.response.md', 'the note does not point at the trusted response file');
  assert.strictEqual(answer.fields.note.text, undefined, 'the smuggled extra property survived the replacement');

  var lines = MindCallLog.readRunLogEvents(RUN_DIR)
    .filter(function (e) { return e.call && e.call.callId === 'log-r'; })
    .map(function (e) { return JSON.stringify(e); })
    .join('\n');
  assert.strictEqual(lines.indexOf(smuggledMarker), -1, 'the smuggled payload marker leaked into the published log lines');
});

/* ---------- (s) a large collection of short strings is a reference as a whole ---------- */
test('(s) twenty thousand short findings do not inflate the log line: the collection is a reference', function () {
  var findingsMarker = 'MARKER-FINDINGS-7f3a9c1e';
  var findings = [];
  for (var i = 0; i < 20000; i++) {
    findings.push('finding ' + i + ' ' + findingsMarker);
  }
  Mind.writeRequest(RUN_DIR, 'log-s', 'Score this package.', 'seat-scores', { stage: 'runScoringPanel', agent: 'pm-agent' });
  responseFile('log-s', seatScoresResponse());
  var answer = MindCallLog.recordAnswer(RUN_DIR, 'log-s', {
    fields: { scores: { 'Problem clarity': 5 }, findings: findings },
    prose: 'short prose',
    attempts: 0,
    status: 'answered',
    errors: null,
    feedback: null,
    stage: 'runScoringPanel',
    agent: 'pm-agent'
  });
  assert.ok(answer, 'no log entry for log-s');
  /* The whole collection is a reference, not twenty thousand
   * inline strings; the small safe field still stays inline. */
  assert.ok(answer.fields.findings && answer.fields.findings.kind === 'artifact', 'the large findings collection was inlined instead of referenced');
  assert.strictEqual(answer.fields.scores['Problem clarity'], 5, 'the small safe field did not stay inline');

  var lines = MindCallLog.readRunLogEvents(RUN_DIR)
    .filter(function (e) { return e.call && e.call.callId === 'log-s'; })
    .map(function (e) { return JSON.stringify(e); })
    .join('\n');
  assert.strictEqual(lines.indexOf(findingsMarker), -1, 'the findings marker leaked into the published log lines');
  assert.ok(lines.length < 10000, 'the published log lines for this call are unexpectedly large: ' + lines.length + ' characters');
});

/* ---------- (t) a fabricated artifact claim is replaced by the trusted response reference ---------- */
test('(t) a model-supplied artifact claim with marker-laden path and sha256 is replaced by the trusted reference', function () {
  var pathMarker = 'MARKER-FABRICATED-PATH-7f3a9c1e';
  var shaMarker = 'MARKER-FABRICATED-SHA-7f3a9c1e';
  Mind.writeRequest(RUN_DIR, 'log-t', 'Score this package.', 'seat-scores', { stage: 'runScoringPanel', agent: 'pm-agent' });
  responseFile('log-t', seatScoresResponse());
  /* A fabricated artifact claim: a long path and a long
   * fingerprint, both carrying markers. Neither comes from the
   * system, so neither may survive inline. */
  var answer = MindCallLog.recordAnswer(RUN_DIR, 'log-t', {
    fields: { scores: { 'Problem clarity': 5 }, note: { kind: 'artifact', path: '/tmp/' + pathMarker + '-' + 'x'.repeat(5000), sha256: shaMarker + '-' + 'y'.repeat(500), bytes: 5652 } },
    prose: 'short prose',
    attempts: 0,
    status: 'answered',
    errors: null,
    feedback: null,
    stage: 'runScoringPanel',
    agent: 'pm-agent'
  });
  assert.ok(answer, 'no log entry for log-t');
  /* The fabricated claim is gone; what remains is the trusted
   * response reference for this call, pointing at the response
   * file the system wrote. */
  assert.ok(answer.fields.note && answer.fields.note.kind === 'artifact', 'the fabricated claim was not replaced by a reference');
  assert.strictEqual(answer.fields.note.path, 'mind-calls/log-t.response.md', 'the note does not point at the trusted response file');
  assert.strictEqual(answer.fields.scores['Problem clarity'], 5, 'the small safe field did not stay inline');

  var lines = MindCallLog.readRunLogEvents(RUN_DIR)
    .filter(function (e) { return e.call && e.call.callId === 'log-t'; })
    .map(function (e) { return JSON.stringify(e); })
    .join('\n');
  assert.strictEqual(lines.indexOf(pathMarker), -1, 'the fabricated path marker leaked into the published log lines');
  assert.strictEqual(lines.indexOf(shaMarker), -1, 'the fabricated fingerprint marker leaked into the published log lines');
  assert.ok(lines.length < 10000, 'the published log lines for this call are unexpectedly large: ' + lines.length + ' characters');
});

/* ---------- cleanup + summary ---------- */
fs.rmSync(RUN_DIR, { recursive: true, force: true });
console.log('');
console.log(passed + ' passed, ' + failed + ' failed, ' + (passed + failed) + ' total');
if (failed > 0) process.exitCode = 1;
