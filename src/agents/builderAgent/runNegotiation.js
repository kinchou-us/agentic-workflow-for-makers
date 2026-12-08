/*
 * runNegotiation.js — Act 2, stage 4: the bounded negotiation
 * between the builder's engineering assessment and the PM agent's
 * product response (Decision Log P-012).
 *
 * The rules, mechanically:
 *   - At most MAX_NEGOTIATION_ROUNDS rounds of assessment ⇄ response.
 *   - A GREEN assessment converges at once: the commitment is the
 *     package as proposed, and no product response is needed.
 *   - A product response of "accept" commits a yellow assessment.
 *     Accepting a red assessment acknowledges a decline and writes
 *     declined-commitment.md. A red counterproposal can use a remaining round.
 *   - A product response that declares a change to the customer's
 *     own priorities can NEVER converge here — priority changes need
 *     the customer's re-confirmation — so the negotiation escalates.
 *   - Anything else after the final round escalates.
 * Convergence writes commitment-record.md (the package as committed
 * + the engineering commitment: stance, phases, estimates) — the
 * builder's actual build input. Non-convergence writes
 * escalation-record.md and the run stops for human arbitration:
 * agents negotiate facts and options; humans arbitrate the residue
 * and own the commitment.
 *
 * Plain node, no dependencies.
 */
'use strict';

var fs = require('node:fs');
var path = require('node:path');

var RunLog = require('../shared/logRunEvent.js');
var WriteAssessment = require('./writeEngineeringAssessment.js');
var ProductResponse = require('./answerAssessmentWithProductResponse.js');

var STAGE_NAME = 'runNegotiation';
var AGENT_NAME = 'builder-agent';
var MAX_NEGOTIATION_ROUNDS = 2;

/* Renders the commitment record: what the builder builds from. */
function renderCommitmentRecord(packageText, finalAssessment, roundsUsed, convergedHow) {
  var lines = [
    '# Commitment Record',
    '',
    'The negotiation converged in ' + roundsUsed + ' round(s): ' + convergedHow + '. This record is the builder\'s build input — the customer intent package as committed, plus the engineering commitment.',
    '',
    '## Engineering commitment',
    '',
    '- **Verdict:** ' + finalAssessment.verdict,
    '',
    '### Findings',
    ''
  ];
  finalAssessment.findings.forEach(function (finding) { lines.push('- ' + finding); });
  lines.push('', '### Phasing', '', finalAssessment.phasing, '', '### Costs', '', finalAssessment.costs, '');
  lines.push('## The customer intent package, as committed', '', packageText.trim(), '');
  return lines.join('\n');
}

/* Renders the escalation record handed to the human arbitrator:
 * every round's assessment and response, and why the negotiation
 * did not converge. */
function renderEscalationRecord(rounds, escalationReason) {
  var lines = [
    '# Escalation Record — for human arbitration',
    '',
    'The negotiation did not converge. Reason: ' + escalationReason,
    '',
    'The arbitrator is the leader who owns both the outcome and the resources. Agents negotiate facts and options; humans arbitrate the residue and own the commitment.',
    ''
  ];
  rounds.forEach(function (round) {
    lines.push('## Round ' + round.roundNumber, '');
    lines.push('**Engineering assessment: ' + round.assessment.verdict + '** — phasing: ' + round.assessment.phasing, '');
    if (round.response) {
      lines.push('**Product response: ' + round.response.decision + '**' +
        (round.response.changes_customer_priorities ? ' (declares a change to the customer\'s priorities)' : '') +
        ' — ' + round.response.notes, '');
    }
  });
  return lines.join('\n');
}

/* Runs the negotiation stage.
 *   context.runDir, context.mindMode, context.stubFixtureDir
 * Returns { outcome: 'converged', roundsUsed, finalAssessment } or
 * { outcome: 'escalated', reason } or a mind-call outcome object
 * when a call in the current round has no valid answer yet.
 * An accepted red assessment returns { outcome: 'declined', reason }.
 * A saved commitment requires a green or yellow verdict to resume. */
function runNegotiationStage(context) {
  var commitmentPath = path.join(context.runDir, 'commitment-record.md');
  var escalationPath = path.join(context.runDir, 'escalation-record.md');
  var declinePath = path.join(context.runDir, 'declined-commitment.md');
  if (fs.existsSync(declinePath)) {
    return { outcome: 'declined', reason: 'Engineering already declined. See declined-commitment.md.' };
  }
  if (fs.existsSync(commitmentPath)) {
    var savedCommitment = fs.readFileSync(commitmentPath, 'utf8').split('## The customer intent package, as committed')[0];
    var savedVerdict = /^## Engineering commitment\r?\n(?:\r?\n)*- \*\*Verdict:\*\* ([a-z]+)[ \t]*$/m.exec(savedCommitment);
    if (!savedVerdict || (savedVerdict[1] !== 'green' && savedVerdict[1] !== 'yellow')) {
      return { outcome: 'escalated', reason: 'The saved commitment does not contain an eligible green or yellow verdict.' };
    }
    RunLog.logRunEvent(context.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-skipped',
      inputs: [commitmentPath], outputs: [], outcome: 'skipped',
      detail: 'The negotiation already converged; the commitment record stands.'
    });
    return { outcome: 'converged', fromRecord: true };
  }
  if (fs.existsSync(escalationPath)) {
    RunLog.logRunEvent(context.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-skipped',
      inputs: [escalationPath], outputs: [], outcome: 'skipped',
      detail: 'The negotiation already escalated; the escalation record stands for human arbitration.'
    });
    return { outcome: 'escalated', fromRecord: true };
  }

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-started',
    inputs: ['customer-intent-package.md', 'gate-report.md'], outputs: [], outcome: 'ok',
    detail: 'Negotiation opens: at most ' + MAX_NEGOTIATION_ROUNDS + ' rounds of engineering assessment ⇄ product response.'
  });

  var packageText = fs.readFileSync(path.join(context.runDir, 'customer-intent-package.md'), 'utf8');
  var rounds = [];
  var previousProductResponse = null;

  for (var roundNumber = 1; roundNumber <= MAX_NEGOTIATION_ROUNDS; roundNumber++) {
    var assessmentResult = WriteAssessment.runWriteEngineeringAssessmentStage(context, roundNumber, previousProductResponse);
    if (assessmentResult.outcome !== 'filed') return assessmentResult;
    var assessment = assessmentResult.assessment;
    var roundRecord = { roundNumber: roundNumber, assessment: assessment, response: null };
    rounds.push(roundRecord);

    if (assessment.verdict === 'green') {
      fs.writeFileSync(commitmentPath, renderCommitmentRecord(packageText, assessment, roundNumber, 'the engineering assessment is green — commit as proposed'));
      RunLog.logRunEvent(context.runDir, {
        agent: AGENT_NAME, stage: STAGE_NAME, event: 'negotiation-converged',
        inputs: ['engineering-assessment-round-' + roundNumber + '.json'], outputs: [commitmentPath],
        outcome: 'converged',
        detail: 'Converged in round ' + roundNumber + ': green assessment — the builder commits to the package as proposed.'
      });
      return { outcome: 'converged', roundsUsed: roundNumber, finalAssessment: assessment };
    }

    var responseResult = ProductResponse.runAnswerAssessmentWithProductResponseStage(context, roundNumber, assessment);
    if (responseResult.outcome !== 'filed') return responseResult;
    var response = responseResult.response;
    roundRecord.response = response;

    if (response.changes_customer_priorities) {
      var priorityReason = 'the product response in round ' + roundNumber + ' declares a change to the customer\'s own priority order, which needs the customer\'s re-confirmation and cannot converge this negotiation';
      fs.writeFileSync(escalationPath, renderEscalationRecord(rounds, priorityReason));
      RunLog.logRunEvent(context.runDir, {
        agent: AGENT_NAME, stage: STAGE_NAME, event: 'negotiation-escalated',
        inputs: ['product-response-round-' + roundNumber + '.json'], outputs: [escalationPath],
        outcome: 'escalated', detail: 'Escalated: ' + priorityReason + '.'
      });
      return { outcome: 'escalated', reason: priorityReason };
    }

    if (assessment.verdict === 'red' && response.decision === 'accept') {
      var declineReason = 'The PM accepted the engineering refusal in round ' + roundNumber + '. No build was authorized.';
      fs.writeFileSync(declinePath, [
        '# Declined Commitment', '', declineReason, '',
        '## Engineering findings', '',
        ...assessment.findings.map(function (finding) { return '- ' + finding; }),
        '', '## PM response', '', response.notes, ''
      ].join('\n'));
      RunLog.logRunEvent(context.runDir, {
        agent: AGENT_NAME, stage: STAGE_NAME, event: 'negotiation-declined',
        inputs: ['engineering-assessment-round-' + roundNumber + '.json', 'product-response-round-' + roundNumber + '.json'],
        outputs: [declinePath], outcome: 'declined', detail: declineReason
      });
      return { outcome: 'declined', reason: declineReason };
    }

    if (assessment.verdict === 'yellow' && response.decision === 'accept') {
      fs.writeFileSync(commitmentPath, renderCommitmentRecord(packageText, assessment, roundNumber, 'the PM agent accepted the engineering assessment (verdict: ' + assessment.verdict + ', with its phasing and costs)'));
      RunLog.logRunEvent(context.runDir, {
        agent: AGENT_NAME, stage: STAGE_NAME, event: 'negotiation-converged',
        inputs: ['engineering-assessment-round-' + roundNumber + '.json', 'product-response-round-' + roundNumber + '.json'],
        outputs: [commitmentPath], outcome: 'converged',
        detail: 'Converged in round ' + roundNumber + ': the PM agent accepted the ' + assessment.verdict + ' assessment; the commitment carries its phasing and costs.'
      });
      return { outcome: 'converged', roundsUsed: roundNumber, finalAssessment: assessment };
    }

    previousProductResponse = response;
  }

  var exhaustedReason = 'no convergence after ' + MAX_NEGOTIATION_ROUNDS + ' rounds';
  fs.writeFileSync(escalationPath, renderEscalationRecord(rounds, exhaustedReason));
  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'negotiation-escalated',
    inputs: [], outputs: [escalationPath], outcome: 'escalated',
    detail: 'Escalated: ' + exhaustedReason + '. The record goes to the human arbitrator.'
  });
  return { outcome: 'escalated', reason: exhaustedReason };
}

module.exports = {
  MAX_NEGOTIATION_ROUNDS: MAX_NEGOTIATION_ROUNDS,
  renderCommitmentRecord: renderCommitmentRecord,
  renderEscalationRecord: renderEscalationRecord,
  runNegotiationStage: runNegotiationStage
};
