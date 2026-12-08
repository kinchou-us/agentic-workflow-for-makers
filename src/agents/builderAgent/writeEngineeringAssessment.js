/*
 * writeEngineeringAssessment.js — Act 2, stage 2 (the negotiation
 * opens): the builder agent's engineering assessment.
 *
 * The builder reads the hand-off — the passed customer intent
 * package and the gate report, and nothing else — and answers with
 * an engineering judgment on TECH TURF ONLY (Decision Log P-012):
 *
 *   green  — commit as proposed;
 *   yellow — commit with phasing or tweaks, costs attached;
 *   red    — cannot commit, with findings and what would make the
 *            package committable.
 *
 * The assessment is a mind call (schema 'assessment'); the machinery
 * files it to <runDir>/engineering-assessment.json for the
 * negotiation stage to work from.
 *
 * Plain node, no dependencies.
 */
'use strict';

var fs = require('node:fs');
var path = require('node:path');

var RunLog = require('../shared/logRunEvent.js');
var MindCall = require('../shared/issueMindCallAndReadAnswer.js');

var STAGE_NAME = 'writeEngineeringAssessment';
var AGENT_NAME = 'builder-agent';

/* Builds the assessment call's id for a negotiation round
 * (round 1: 'assessment', round 2: 'assessment-round-2'). */
function assessmentCallIdForRound(roundNumber) {
  return roundNumber === 1 ? 'assessment' : 'assessment-round-' + roundNumber;
}

/* Assembles the engineering-assessment prompt: the builder persona's
 * instructions, the package, the gate report, and — from round 2 —
 * the PM agent's last product response. Returns the prompt text. */
function assembleAssessmentPrompt(packageText, gateReportText, previousProductResponse) {
  var parts = [
    'You are the builder agent: the engineering side of a two-agent system. You have received a hand-off — a customer intent package that passed the IntentGate, and its gate report. You build from the commitment that comes out of this negotiation, never from anything else.',
    '',
    '## Your task: the engineering assessment',
    '',
    'Judge the package on ENGINEERING turf only: feasibility, cost, risk, phasing. You do not touch product content — priorities, scope order, and what the customer asked for are the PM agent\'s turf, and the package arrives customer-confirmed.',
    '',
    'Answer with exactly one verdict:',
    '- "green": commit as proposed.',
    '- "yellow": commit with phasing or tweaks — describe the phasing and attach the costs.',
    '- "red": cannot commit — give the findings, and say (inside the findings) what would make the package committable.',
    '',
    '---',
    '## The customer intent package (passed, customer-confirmed)',
    '',
    packageText.trim(),
    '',
    '---',
    '## The gate report',
    '',
    gateReportText.trim()
  ];
  if (previousProductResponse) {
    parts.push(
      '',
      '---',
      '## The PM agent\'s product response to your previous assessment',
      '',
      'Decision: ' + previousProductResponse.decision,
      '',
      previousProductResponse.notes
    );
  }
  parts.push(MindCall.mindCallFormatInstructions('assessment', [
    '- "verdict": "green" when this engineering team can commit as proposed, "yellow" when this team can commit with conditions, or "red" when this team cannot commit. Judge this team’s commitment. If another team owns the requested work and no engineering change is requested, return "red", name the owner supported by the package, and state that this team declines. An existing dashboard export owned by Reporting Operations is an example.',
    '- "findings": an array of your engineering findings — the judgment itself, point by point (for red: what blocks the commitment, and what would make it committable)',
    '- "costs": the costs of the commitment as one text — people, time, risk (for green with no phasing, say so plainly)',
    '- "phasing": the phasing you commit to, as one text — the phases in order with their scopes and estimates (for green as proposed, state that it is a single phase, as proposed)'
  ]));
  return parts.join('\n');
}

/* Runs the assessment stage for one negotiation round.
 *   context.runDir, context.mindMode, context.stubFixtureDir
 *   roundNumber — 1 or 2
 *   previousProductResponse — round 2 only: the PM agent's response
 *     fields from the previous round (else null)
 * Returns { outcome: 'filed', assessment } or a mind-call outcome
 * object. Skips per round when that round's assessment is filed. */
function runWriteEngineeringAssessmentStage(context, roundNumber, previousProductResponse) {
  var callId = assessmentCallIdForRound(roundNumber);
  var recordPath = path.join(context.runDir, 'engineering-assessment-round-' + roundNumber + '.json');
  if (fs.existsSync(recordPath)) {
    var existing = JSON.parse(fs.readFileSync(recordPath, 'utf8'));
    RunLog.logRunEvent(context.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-skipped',
      inputs: [recordPath], outputs: [existing.verdict], outcome: 'skipped',
      detail: 'Engineering assessment for round ' + roundNumber + ' already filed: ' + existing.verdict + '.'
    });
    return { outcome: 'filed', assessment: existing };
  }

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-started',
    inputs: ['customer-intent-package.md', 'gate-report.md'], outputs: [], outcome: 'ok',
    detail: 'Writing the engineering assessment, round ' + roundNumber + ' (tech turf only).'
  });

  var packageText = fs.readFileSync(path.join(context.runDir, 'customer-intent-package.md'), 'utf8');
  var gateReportText = fs.readFileSync(path.join(context.runDir, 'gate-report.md'), 'utf8');
  var promptText = assembleAssessmentPrompt(packageText, gateReportText, previousProductResponse || null);
  var answer = MindCall.issueMindCallAndReadAnswer({
    runDir: context.runDir,
    callId: callId,
    promptText: promptText,
    schemaName: 'assessment',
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
    outcome: answer.fields.verdict,
    detail: 'Engineering assessment, round ' + roundNumber + ': ' + answer.fields.verdict + ' — phasing: ' + answer.fields.phasing
  });
  return { outcome: 'filed', assessment: answer.fields };
}

module.exports = {
  assessmentCallIdForRound: assessmentCallIdForRound,
  assembleAssessmentPrompt: assembleAssessmentPrompt,
  runWriteEngineeringAssessmentStage: runWriteEngineeringAssessmentStage
};
