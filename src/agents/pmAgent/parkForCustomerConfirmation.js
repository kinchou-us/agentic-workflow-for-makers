/*
 * parkForCustomerConfirmation.js — Act 1, stage 11: the customer
 * confirms (IntentGate Standard v1.2, "Customer confirmation").
 *
 * The scored pass is necessary but not sufficient: the customer
 * named in the package's declaration confirms the package from a
 * plain view — three minutes, top problem first, no scoring detail,
 * nothing from the evidence raw.
 *
 * This stage writes <runDir>/confirmation-request.md (the plain
 * view, rendered from the package's own section 9 — the package
 * ships its confirmation view with it) and then reads
 * <runDir>/confirmation-decision.json. ONLY an explicit
 * { "decision": "confirm" } proceeds. An absent file, a "decline",
 * or any other value — free text like "looks ok" included — leaves
 * the run PARKED. Silence is never confirmation (machinery
 * requirement: no timeout-approve). A decline records its reason
 * and stops the run.
 *
 * Plain node, no dependencies.
 */
'use strict';

var fs = require('node:fs');
var path = require('node:path');

var RunLog = require('../shared/logRunEvent.js');
var TemplateValidation = require('./validatePackageAgainstTemplate.js');

var STAGE_NAME = 'parkForCustomerConfirmation';
var AGENT_NAME = 'pm-agent';

/**
 * Extract the draft summary fields that a customer needs to review.
 * @param {string} packageText - The generated intent package in Markdown.
 * @returns {string} Draft summary or a link to the full package.
 */
function extractCustomerConfirmationView(packageText) {
  var sections = TemplateValidation.extractNumberedSections(packageText);
  var view = sections.find(function (section) { return section.number === 9; });
  var fields = [
    [/^(?:problem restated|the problem, in your words)\b/i, 'Draft problem'],
    [/^(?:priority list|what this package prioritizes)\b/i, 'Draft priorities'],
    [/^set aside, visibly\b/i, 'Draft deferrals'],
    [/^(?:divergence notes|one inference to rule on)\b/i, 'Draft divergences and inferences']
  ];
  var summary = [];
  var activeField = false;
  (view ? view.body : '').split('\n').forEach(function (line) {
    var item = line.trim().replace(/^(?:[-*+]|\d+[.)]|#{1,6})\s+/, '').replace(/\*\*/g, '');
    if (/^(?:customer (?:answer|decision|approval|confirmation)|(?:the )?behavioral sentence|verbatim)\b/i.test(item)) {
      activeField = false;
      return;
    }
    var legacyProblem = /^the problem, in your words\./i.exec(item);
    var separator = legacyProblem ? legacyProblem[0].length - 1 : item.indexOf(':');
    var field = fields.find(function (entry) { return separator >= 0 && entry[0].test(item.slice(0, separator)); });
    if (field) {
      activeField = true;
      summary.push('> **' + field[1] + ':** ' + item.slice(separator + 1).trim());
    } else if (activeField && line.trim()) {
      summary.push('> ' + line.trim());
    }
  });
  summary.push('Review the [full draft intent package](customer-intent-package.md) before deciding.');
  return summary.join('\n\n');
}

/* Renders the confirmation request: the customer's plain view,
 * exactly what the customer is asked to confirm or decline. The
 * opening line states what happened, honestly for the lane: on the
 * full gate the package was scored PASS; on the fast lane the light
 * checks pass (problem declared, traces spot-checked) and no panel
 * scored it. `lane` is optional and defaults to the full-gate
 * wording when absent. */
function renderConfirmationRequest(confirmingCustomerName, plainViewText, lane) {
  var whatHappened = lane === 'fast-lane'
    ? 'The light checks pass: the problem is declared in the fixed format and every must-solve requirement\'s trace was spot-checked against the evidence. No panel scored this package — the fast lane skips the scoring. Before it goes to the builder, the customer confirms it from this plain view.'
    : 'The gate has scored this package PASS. Before it goes to the builder, the customer confirms it from this plain view.';
  return [
    '# Confirmation Request — for ' + confirmingCustomerName,
    '',
    whatHappened,
    '',
    '---',
    '',
    '**Customer decision: Pending.** The text below is a draft summary generated from the package.',
    '',
    plainViewText,
    '',
    '---',
    '',
    'Ask the customer to state what they will do differently in their own words. Record their answer separately from the draft.',
    '',
    'To confirm, write confirmation-decision.json in this run folder with exactly: {"decision": "confirm"}',
    'To decline: {"decision": "decline", "reason": "why, in the customer\'s words"}',
    'Anything else — including no file at all — leaves the run parked. Silence is never confirmation.',
    ''
  ].join('\n');
}

/* Reads the confirmation decision and classifies it.
 *   decisionFilePath — path to confirmation-decision.json
 * Returns one of:
 *   { state: 'confirmed' }
 *   { state: 'declined', reason }
 *   { state: 'parked', problem } — absent file, unreadable file, or
 *     any value other than an explicit confirm/decline object */
function readConfirmationDecision(decisionFilePath) {
  if (!fs.existsSync(decisionFilePath)) {
    return { state: 'parked', problem: 'no confirmation-decision.json filed yet' };
  }
  var parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(decisionFilePath, 'utf8'));
  } catch (err) {
    return { state: 'parked', problem: 'confirmation-decision.json is not readable JSON: ' + err.message };
  }
  if (parsed && parsed.decision === 'confirm') {
    return { state: 'confirmed' };
  }
  if (parsed && parsed.decision === 'decline') {
    return { state: 'declined', reason: typeof parsed.reason === 'string' ? parsed.reason : '(no reason recorded)' };
  }
  return {
    state: 'parked',
    problem: 'the filed decision is not an explicit confirm or decline (found: ' + JSON.stringify(parsed) + ')'
  };
}

/* Runs the confirmation stage.
 *   context.runDir
 *   context.confirmingCustomerName — the customer named in the
 *     package declaration; the request is addressed to them
 * Writes or refreshes the pending request; then reads the
 * decision file. Returns { state, ... } per readConfirmationDecision.
 * A confirmed decision is recorded in confirmation-record.json; a
 * decline in confirmation-decline.json. */
function runParkForCustomerConfirmationStage(context) {
  var requestPath = path.join(context.runDir, 'confirmation-request.md');
  var decisionPath = path.join(context.runDir, 'confirmation-decision.json');
  var recordPath = path.join(context.runDir, 'confirmation-record.json');

  if (fs.existsSync(recordPath)) {
    var recorded = JSON.parse(fs.readFileSync(recordPath, 'utf8'));
    RunLog.logRunEvent(context.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-skipped',
      inputs: [recordPath], outputs: [recorded.state], outcome: 'skipped',
      detail: 'Confirmation already resolved: ' + recorded.state + '.'
    });
    return recorded;
  }

  var packageText = fs.readFileSync(path.join(context.runDir, 'customer-intent-package.md'), 'utf8');
  var plainViewText = extractCustomerConfirmationView(packageText);
  var requestText = renderConfirmationRequest(context.confirmingCustomerName, plainViewText, context.lane);
  var existingRequest = fs.existsSync(requestPath) ? fs.readFileSync(requestPath, 'utf8') : null;
  if (existingRequest !== requestText) {
    fs.writeFileSync(requestPath, requestText);
    RunLog.logRunEvent(context.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: existingRequest === null ? 'confirmation-requested' : 'confirmation-request-refreshed',
      inputs: ['customer-intent-package.md (section 9)'], outputs: [requestPath],
      outcome: 'parked',
      detail: 'Plain view written for ' + context.confirmingCustomerName + '; the run parks here until an explicit decision is filed. Silence is never confirmation.'
    });
  }

  var decision = readConfirmationDecision(decisionPath);
  if (decision.state === 'parked') {
    RunLog.logRunEvent(context.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: 'confirmation-parked',
      inputs: [decisionPath], outputs: [], outcome: 'parked',
      detail: 'Run parked at customer confirmation: ' + decision.problem + '.'
    });
    return decision;
  }

  var record = {
    state: decision.state,
    decidedAt: new Date().toISOString(),
    reason: decision.state === 'declined' ? decision.reason : null
  };
  fs.writeFileSync(recordPath, JSON.stringify(record, null, 2) + '\n');
  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'confirmation-' + decision.state,
    inputs: [decisionPath], outputs: [recordPath], outcome: decision.state,
    detail: decision.state === 'confirmed'
      ? 'The customer confirmed the package explicitly. The gate is complete; the hand-off may be written.'
      : 'The customer declined the package. Recorded reason: ' + decision.reason + ' — the run stops here.'
  });
  return record;
}

module.exports = {
  extractCustomerConfirmationView: extractCustomerConfirmationView,
  renderConfirmationRequest: renderConfirmationRequest,
  readConfirmationDecision: readConfirmationDecision,
  runParkForCustomerConfirmationStage: runParkForCustomerConfirmationStage
};
