/*
 * answerAssessmentWithProductResponse.js — Act 2, stage 3 (the
 * negotiation's other side): the PM agent's product response.
 *
 * This stage lives in the builder agent's folder because Act 2 runs
 * it — the negotiation happens after the hand-off, with the builder
 * driving — but the prompt speaks AS THE PM AGENT, on product turf
 * only (Decision Log P-012): it may accept the engineering
 * assessment as the commitment, or counter with product reasoning.
 * It may NOT quietly change the customer's own priority order: a
 * response that changes customer priorities cannot converge the
 * negotiation (priority changes need the customer's
 * re-confirmation), and the negotiation machinery enforces that.
 *
 * The response is a mind call (schema 'product-response'); the
 * machinery files it to <runDir>/product-response-round-<n>.json.
 *
 * Plain node, no dependencies.
 */
'use strict';

var fs = require('node:fs');
var path = require('node:path');

var RunLog = require('../shared/logRunEvent.js');
var MindCall = require('../shared/issueMindCallAndReadAnswer.js');

var STAGE_NAME = 'answerAssessmentWithProductResponse';
var AGENT_NAME = 'pm-agent';

/* Builds the product-response call's id for a negotiation round. */
function productResponseCallIdForRound(roundNumber) {
  return roundNumber === 1 ? 'product-response' : 'product-response-round-' + roundNumber;
}

/* Assembles the product-response prompt, written in the PM agent's
 * voice. Returns the prompt text. */
function assembleProductResponsePrompt(packageText, assessment) {
  var parts = [
    'You are the PM agent: the product side of a two-agent system. You drafted the customer intent package below; it passed the IntentGate and the customer confirmed it. The builder agent has now answered with an engineering assessment, and the negotiation between you is how the two sides reach a commitment the builder can build from.',
    '',
    '## Your task: the product response',
    '',
    'Answer on PRODUCT turf only: whether the assessment\'s phasing and costs still serve the customer\'s confirmed priorities, and what product-side adjustment you offer if they do not. You do not judge engineering feasibility — that is the builder\'s turf.',
    '',
    'One hard boundary: you cannot change the customer\'s own priority order on your own authority. If what you propose changes the customer\'s priorities, declare it (changes_customer_priorities: true) — such a change needs the customer\'s re-confirmation and cannot close this negotiation.',
    '',
    'For a yellow assessment, "accept" takes the proposed engineering commitment. For a red assessment, "accept" acknowledges the engineering decline and authorizes no build. If another team owns the work and routing it there preserves the confirmed intent, use "accept" and name the routing in notes. Use "counter" only when you are proposing a specific change for engineering to reassess.',
    '',
    '---',
    '## The customer intent package (yours; passed and customer-confirmed)',
    '',
    packageText.trim(),
    '',
    '---',
    '## The builder agent\'s engineering assessment',
    '',
    'Verdict: ' + assessment.verdict,
    '',
    'Findings:',
    assessment.findings.map(function (finding) { return '- ' + finding; }).join('\n'),
    '',
    'Phasing: ' + assessment.phasing,
    '',
    'Costs: ' + assessment.costs,
    MindCall.mindCallFormatInstructions('product-response', [
      '- "decision": "accept" or "counter"',
      '- "notes": your product reasoning, in full',
      '- "changes_customer_priorities": true only if your proposal changes the customer\'s own priority order'
    ])
  ];
  return parts.join('\n');
}

/* Runs the product-response stage for one negotiation round.
 *   context.runDir, context.mindMode, context.stubFixtureDir
 *   roundNumber — the round being answered
 *   assessment  — that round's engineering assessment fields
 * Returns { outcome: 'filed', response } or a mind-call outcome
 * object. Skips per round when that round's response is filed. */
function runAnswerAssessmentWithProductResponseStage(context, roundNumber, assessment) {
  var callId = productResponseCallIdForRound(roundNumber);
  var recordPath = path.join(context.runDir, 'product-response-round-' + roundNumber + '.json');
  if (fs.existsSync(recordPath)) {
    var existing = JSON.parse(fs.readFileSync(recordPath, 'utf8'));
    RunLog.logRunEvent(context.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-skipped',
      inputs: [recordPath], outputs: [existing.decision], outcome: 'skipped',
      detail: 'Product response for round ' + roundNumber + ' already filed: ' + existing.decision + '.'
    });
    return { outcome: 'filed', response: existing };
  }

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-started',
    inputs: ['customer-intent-package.md', 'engineering-assessment-round-' + roundNumber + '.json'],
    outputs: [], outcome: 'ok',
    detail: 'The PM agent answers the round ' + roundNumber + ' engineering assessment (product turf only).'
  });

  var packageText = fs.readFileSync(path.join(context.runDir, 'customer-intent-package.md'), 'utf8');
  var promptText = assembleProductResponsePrompt(packageText, assessment);
  var answer = MindCall.issueMindCallAndReadAnswer({
    runDir: context.runDir,
    callId: callId,
    promptText: promptText,
    schemaName: 'product-response',
    mindMode: context.mindMode,
    stubFixtureDir: context.stubFixtureDir,
    agent: AGENT_NAME,
    stage: STAGE_NAME
  });
  if (answer.outcome !== 'answered') return answer;

  fs.writeFileSync(recordPath, JSON.stringify(answer.fields, null, 2) + '\n');
  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-completed',
    inputs: ['mind-calls/' + callId + '.response.md'], outputs: [recordPath],
    outcome: answer.fields.decision,
    detail: 'Product response, round ' + roundNumber + ': ' + answer.fields.decision +
      (answer.fields.changes_customer_priorities ? ' — DECLARES a change to the customer\'s priorities (cannot converge; needs customer re-confirmation).' : '.')
  });
  return { outcome: 'filed', response: answer.fields };
}

module.exports = {
  productResponseCallIdForRound: productResponseCallIdForRound,
  assembleProductResponsePrompt: assembleProductResponsePrompt,
  runAnswerAssessmentWithProductResponseStage: runAnswerAssessmentWithProductResponseStage
};
