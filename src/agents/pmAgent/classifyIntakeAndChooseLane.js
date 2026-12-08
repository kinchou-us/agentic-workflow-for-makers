/*
 * classifyIntakeAndChooseLane.js — Act 1, stage 1: intake triage.
 *
 * Implements IntentGate Standard v1.2, Step 0a: the requester
 * answers five plain questions about their own world; the SYSTEM
 * classifies the lane from the answers — the requester never
 * classifies their own request. Conflicting or unsure answers route
 * to the full gate: under-classifying is the dangerous error.
 *
 * The answers are data: they live in the use-case folder as
 * intake-answers.json, authored when the use case was assembled.
 * This stage only applies the classification rule to them and writes
 * the run's intake-record.md.
 *
 * Plain node, no dependencies.
 */
'use strict';

var fs = require('node:fs');
var path = require('node:path');

var RunLog = require('../shared/logRunEvent.js');

var STAGE_NAME = 'classifyIntakeAndChooseLane';
var AGENT_NAME = 'pm-agent';

/* The classification rule, applied mechanically to the five intake
 * answers. Each answer is a short coded value from the use-case data:
 *
 *   whoElseUsesIt                'just-me' | 'my-team' | 'other-teams'
 *                                | 'whole-company' | 'customers'
 *   ifWrongForADay               'nothing-much' | 'some-rework'
 *                                | 'bad-decision' | 'leadership-or-customers-see-it'
 *   anythingElseFeedsOffIt       'nothing' | 'other-reports'
 *                                | 'other-systems' | 'an-ai-tool'
 *   oneTimeOrOngoing             'one-time' | 'ongoing'
 *   changesDefinitionOrCalculation 'changes-definition' | 'same-numbers-new-view'
 *
 * Full gate when any of the standard's triggers is present: the
 * number is used company-wide or by customers; a wrong day reaches
 * leadership or customers, or drives a bad decision; something else
 * feeds off it; or the request changes how something is defined or
 * calculated for others. An answer the rule does not recognize is
 * treated as unsure, and unsure also routes to the full gate.
 *
 * Returns { lane, triggersFound, unsureAnswers } where lane is
 * 'full-gate' or 'fast-lane'. */
function classifyLaneFromIntakeAnswers(intakeAnswers) {
  var triggersFound = [];
  var unsureAnswers = [];

  function isOneOf(questionName, value, allowedValues) {
    if (allowedValues.indexOf(value) === -1) {
      unsureAnswers.push(questionName + ': unrecognized answer "' + value + '"');
      return false;
    }
    return true;
  }

  if (isOneOf('whoElseUsesIt', intakeAnswers.whoElseUsesIt, ['just-me', 'my-team', 'other-teams', 'whole-company', 'customers'])) {
    if (intakeAnswers.whoElseUsesIt === 'whole-company' || intakeAnswers.whoElseUsesIt === 'customers') {
      triggersFound.push('the number is used company-wide or by customers (intake question 1)');
    }
  }
  if (isOneOf('ifWrongForADay', intakeAnswers.ifWrongForADay, ['nothing-much', 'some-rework', 'bad-decision', 'leadership-or-customers-see-it'])) {
    if (intakeAnswers.ifWrongForADay === 'bad-decision') {
      triggersFound.push('a wrong day drives a bad decision (intake question 2)');
    }
    if (intakeAnswers.ifWrongForADay === 'leadership-or-customers-see-it') {
      triggersFound.push('leadership or customers see it when it is wrong (intake question 2)');
    }
  }
  if (isOneOf('anythingElseFeedsOffIt', intakeAnswers.anythingElseFeedsOffIt, ['nothing', 'other-reports', 'other-systems', 'an-ai-tool'])) {
    if (intakeAnswers.anythingElseFeedsOffIt !== 'nothing') {
      triggersFound.push('something else feeds off the same numbers: ' + intakeAnswers.anythingElseFeedsOffIt + ' (intake question 3)');
    }
  }
  isOneOf('oneTimeOrOngoing', intakeAnswers.oneTimeOrOngoing, ['one-time', 'ongoing']);
  if (isOneOf('changesDefinitionOrCalculation', intakeAnswers.changesDefinitionOrCalculation, ['changes-definition', 'same-numbers-new-view'])) {
    if (intakeAnswers.changesDefinitionOrCalculation === 'changes-definition') {
      triggersFound.push('the request changes how something is defined or calculated for others (intake question 5)');
    }
  }

  var lane = (triggersFound.length > 0 || unsureAnswers.length > 0) ? 'full-gate' : 'fast-lane';
  return { lane: lane, triggersFound: triggersFound, unsureAnswers: unsureAnswers };
}

/* Renders the intake record: the request, the five answers in plain
 * words, and the system's lane decision with its triggers.
 * Returns the Markdown text. */
function renderIntakeRecord(intakeAnswers, classification) {
  var lines = [
    '# Intake Record',
    '',
    '- **Originating request:** ' + intakeAnswers.originatingRequestId + ' — "' + intakeAnswers.originatingRequestSummary + '"',
    '- **Requester:** ' + intakeAnswers.requesterName,
    '- **Step:** intake triage (IntentGate Standard v1.2, Step 0a) — the requester answers five plain questions; the system classifies the lane.',
    '',
    '## The five answers (as filed with the use case)',
    '',
    '1. Who else uses this, besides you? — `' + intakeAnswers.whoElseUsesIt + '`',
    '2. If this were wrong for a day, what happens? — `' + intakeAnswers.ifWrongForADay + '`',
    '3. Does anything else feed off it? — `' + intakeAnswers.anythingElseFeedsOffIt + '`',
    '4. One-time need, or ongoing? — `' + intakeAnswers.oneTimeOrOngoing + '`',
    '5. Does it change how something gets defined or calculated for others? — `' + intakeAnswers.changesDefinitionOrCalculation + '`',
    '',
    '## Lane decision (the system\'s)',
    '',
    '**' + (classification.lane === 'full-gate' ? 'Full gate' : 'Fast lane') + '.**'
  ];
  classification.triggersFound.forEach(function (trigger) {
    lines.push('- Full-gate trigger: ' + trigger);
  });
  classification.unsureAnswers.forEach(function (unsure) {
    lines.push('- Unsure answer (routes to the full gate): ' + unsure);
  });
  if (classification.lane === 'fast-lane') {
    lines.push('- No full-gate trigger present and every answer recognized: reversible, small reach.');
  }
  lines.push('');
  return lines.join('\n');
}

/* Runs the intake stage.
 *   context.runDir    — the run folder
 *   context.useCaseDir — the use-case folder holding intake-answers.json
 * Writes <runDir>/intake-record.md and <runDir>/intake-classification.json.
 * Returns { lane, triggersFound, unsureAnswers, intakeAnswers }.
 * Skips (idempotently) when the classification file already exists. */
function runClassifyIntakeAndChooseLaneStage(context) {
  var classificationPath = path.join(context.runDir, 'intake-classification.json');
  var intakeAnswersPath = path.join(context.useCaseDir, 'intake-answers.json');
  var intakeAnswers = JSON.parse(fs.readFileSync(intakeAnswersPath, 'utf8'));

  if (fs.existsSync(classificationPath)) {
    var existing = JSON.parse(fs.readFileSync(classificationPath, 'utf8'));
    RunLog.logRunEvent(context.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-skipped',
      inputs: [classificationPath], outputs: [existing.lane], outcome: 'skipped',
      detail: 'Intake classification already filed; lane stands: ' + existing.lane + '.'
    });
    return {
      lane: existing.lane,
      triggersFound: existing.triggersFound,
      unsureAnswers: existing.unsureAnswers,
      intakeAnswers: intakeAnswers
    };
  }

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-started',
    inputs: [intakeAnswersPath], outputs: [], outcome: 'ok',
    detail: 'Classifying the lane for originating request ' + intakeAnswers.originatingRequestId + '.'
  });

  var classification = classifyLaneFromIntakeAnswers(intakeAnswers.answers);
  var recordPath = path.join(context.runDir, 'intake-record.md');
  fs.writeFileSync(recordPath, renderIntakeRecord(intakeAnswers, classification));
  fs.writeFileSync(classificationPath, JSON.stringify({
    lane: classification.lane,
    triggersFound: classification.triggersFound,
    unsureAnswers: classification.unsureAnswers,
    originatingRequestId: intakeAnswers.originatingRequestId
  }, null, 2) + '\n');

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-completed',
    inputs: [intakeAnswersPath], outputs: [recordPath, classificationPath],
    outcome: classification.lane,
    detail: 'Lane classified: ' + classification.lane + ' (' + classification.triggersFound.length + ' full-gate trigger(s), ' + classification.unsureAnswers.length + ' unsure answer(s)).'
  });

  return {
    lane: classification.lane,
    triggersFound: classification.triggersFound,
    unsureAnswers: classification.unsureAnswers,
    intakeAnswers: intakeAnswers
  };
}

module.exports = {
  classifyLaneFromIntakeAnswers: classifyLaneFromIntakeAnswers,
  renderIntakeRecord: renderIntakeRecord,
  runClassifyIntakeAndChooseLaneStage: runClassifyIntakeAndChooseLaneStage
};
