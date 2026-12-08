/*
 * parkForHumanDecision.js — Act 1, stage 10b: a human decides
 * after the re-check (Decision log P-021, the bounded re-check).
 *
 * The re-check is bounded to one extra pass: when it raises
 * objections, the drafting run answers them once, and no third
 * Challenger call is issued. What remains is a human judgment —
 * whether the fix holds — so the run parks here until a human
 * decides. The park writes <runDir>/human-decision-request.md
 * (what the re-check found, and the drafting run's answers to it)
 * and then reads <runDir>/human-decision.json. ONLY an explicit
 * { "decision": "proceed" } continues to confirmation, and ONLY an
 * explicit { "decision": "return-to-discovery" } ends the run.
 * An absent file, or any other value, leaves the run PARKED.
 * Silence is never a decision (the same rule as customer
 * confirmation: no timeout-approve).
 *
 * Plain node, no dependencies.
 */
'use strict';

var fs = require('node:fs');
var path = require('node:path');

var RunLog = require('../shared/logRunEvent.js');

var STAGE_NAME = 'parkForHumanDecision';
var AGENT_NAME = 'pm-agent';

/* Renders the human decision request: what the re-check found, the
 * drafting run's answers, and the two decisions available. The
 * kind of each objection is named — an 'invention' is a claim the
 * evidence does not support, a 'gate-break' is a change to a
 * requirement, priority, or number the evidence does not support. */
function renderHumanDecisionRequest(recheckRecord, recheckAnswersRecord) {
  var lines = [
    '# Human Decision Request — the re-check found something',
    '',
    'The Challenger\'s second pass (the re-check, scoped to the changes the drafting run\'s answers describe) found ' +
      recheckRecord.objections.length + ' problem(s) in those changes. The drafting run answered them once. No further Challenger call is issued — the re-check is bounded to one extra pass — so a human decides whether the fix holds.',
    '',
    '## What the re-check found',
    ''
  ];
  recheckRecord.objections.forEach(function (objection) {
    var answer = null;
    (recheckAnswersRecord.answers || []).forEach(function (answerEntry) {
      if (answerEntry.objection_id === objection.id) answer = answerEntry;
    });
    lines.push('- **' + objection.id + ' (' + objection.kind + '):** ' + objection.text);
    lines.push('  - Basis: ' + objection.basis);
    lines.push('  - Answer: ' + (answer ? answer.disposition + ' — ' + answer.response : '**UNANSWERED**'));
  });
  lines.push(
    '',
    '## Decide',
    '',
    'To proceed to customer confirmation, write human-decision.json in this run folder with exactly: {"decision": "proceed"}',
    'To return the package to discovery, write: {"decision": "return-to-discovery", "reason": "why, in your words"}',
    'Anything else — including no file at all — leaves the run parked. Silence is never a decision.',
    ''
  );
  return lines.join('\n');
}

/* Reads the human decision and classifies it.
 *   decisionFilePath — path to human-decision.json
 * Returns one of:
 *   { state: 'proceed' }
 *   { state: 'return-to-discovery', reason }
 *   { state: 'parked', problem } — absent file, unreadable file, or
 *     any value other than an explicit proceed/return-to-discovery
 *     object */
function readHumanDecision(decisionFilePath) {
  if (!fs.existsSync(decisionFilePath)) {
    return { state: 'parked', problem: 'no human-decision.json filed yet' };
  }
  var parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(decisionFilePath, 'utf8'));
  } catch (err) {
    return { state: 'parked', problem: 'human-decision.json is not readable JSON: ' + err.message };
  }
  if (parsed && parsed.decision === 'proceed') {
    return { state: 'proceed' };
  }
  if (parsed && parsed.decision === 'return-to-discovery') {
    return { state: 'return-to-discovery', reason: typeof parsed.reason === 'string' ? parsed.reason : '(no reason recorded)' };
  }
  return {
    state: 'parked',
    problem: 'the filed decision is not an explicit proceed or return-to-discovery (found: ' + JSON.stringify(parsed) + ')'
  };
}

/* Runs the human-decision stage.
 *   context.runDir
 * Writes human-decision-request.md on first entry; then reads the
 * decision file. Returns { state, ... } per readHumanDecision. A
 * resolved decision is recorded in human-decision-record.json. */
function runParkForHumanDecisionStage(context) {
  var requestPath = path.join(context.runDir, 'human-decision-request.md');
  var decisionPath = path.join(context.runDir, 'human-decision.json');
  var recordPath = path.join(context.runDir, 'human-decision-record.json');

  if (fs.existsSync(recordPath)) {
    var recorded = JSON.parse(fs.readFileSync(recordPath, 'utf8'));
    RunLog.logRunEvent(context.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-skipped',
      inputs: [recordPath], outputs: [recorded.state], outcome: 'skipped',
      detail: 'Human decision already resolved: ' + recorded.state + '.'
    });
    return recorded;
  }

  var recheckRecord = JSON.parse(fs.readFileSync(path.join(context.runDir, 'challenger-recheck-record.json'), 'utf8'));
  var recheckAnswersPath = path.join(context.runDir, 'challenger-recheck-answers-record.json');
  var recheckAnswersRecord = fs.existsSync(recheckAnswersPath)
    ? JSON.parse(fs.readFileSync(recheckAnswersPath, 'utf8'))
    : { answers: [], answeredObjectionIds: [] };

  if (!fs.existsSync(requestPath)) {
    fs.writeFileSync(requestPath, renderHumanDecisionRequest(recheckRecord, recheckAnswersRecord));
    RunLog.logRunEvent(context.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: 'human-decision-requested',
      inputs: ['challenger-recheck-record.json', 'challenger-recheck-answers-record.json'], outputs: [requestPath],
      outcome: 'parked',
      detail: 'Human decision requested: the re-check found ' + recheckRecord.objections.length + ' objection(s), answered once; the run parks until a human decides. Silence is never a decision.'
    });
  }

  var decision = readHumanDecision(decisionPath);
  if (decision.state === 'parked') {
    RunLog.logRunEvent(context.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: 'human-decision-parked',
      inputs: [decisionPath], outputs: [], outcome: 'parked',
      detail: 'Run parked at the human decision: ' + decision.problem + '.'
    });
    return decision;
  }

  var record = {
    state: decision.state,
    decidedAt: new Date().toISOString(),
    reason: decision.state === 'return-to-discovery' ? decision.reason : null
  };
  fs.writeFileSync(recordPath, JSON.stringify(record, null, 2) + '\n');
  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'human-decision-' + decision.state,
    inputs: [decisionPath], outputs: [recordPath], outcome: decision.state,
    detail: decision.state === 'proceed'
      ? 'The human decided to proceed: the re-check\'s fix holds, and the run continues to customer confirmation.'
      : 'The human decided to return the package to discovery. Recorded reason: ' + decision.reason + ' — the run stops here.'
  });
  return record;
}

module.exports = {
  renderHumanDecisionRequest: renderHumanDecisionRequest,
  readHumanDecision: readHumanDecision,
  runParkForHumanDecisionStage: runParkForHumanDecisionStage
};
