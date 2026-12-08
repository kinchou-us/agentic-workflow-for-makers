/*
 * answerChallengerRecheckObjections.js — Act 1, stage 9c: the
 * drafting run answers the re-check's objections, once
 * (Decision log P-021, the bounded re-check).
 *
 * The re-check is bounded to one extra pass: when it raises
 * objections, the drafting run answers them in this single call,
 * and no third Challenger call is issued — a loop without a bound
 * can run forever, and "until zero objections" is not a
 * termination condition. What happens after these answers is the
 * runner's call, not this stage's: the verdict is still computed
 * from the first version's scores and the first objections'
 * coverage, and a run whose re-check found anything parks for a
 * human decision before confirmation.
 *
 * When the re-check is clean this stage issues no call at all and
 * returns 'not-needed': there is nothing to answer.
 *
 * The answers call's prompt: the drafting-run prompt file, the
 * frozen evidence, the package, and the re-check's objections.
 *
 * Plain node, no dependencies.
 */
'use strict';

var fs = require('node:fs');
var path = require('node:path');

var RunLog = require('../shared/logRunEvent.js');
var MindCall = require('../shared/issueMindCallAndReadAnswer.js');
var Freeze = require('./freezeEvidenceAndJudgeReadiness.js');

var STAGE_NAME = 'answerChallengerRecheckObjections';
var AGENT_NAME = 'pm-agent';
var CALL_ID = 'challenger-recheck-answers';

/* Assembles the re-check answers call's prompt. Returns the prompt
 * text. The re-check's objections carry a kind ('invention' or
 * 'gate-break') that the first objections do not, so the task text
 * names it: an 'invention' objection is answered by removing the
 * unsupported claim or citing the evidence that supports it. */
function assembleRecheckAnswersPrompt(projectRoot, frozenEvidenceText, packageText, objections) {
  var draftingPrompt = fs.readFileSync(path.join(projectRoot, 'prompts', 'drafting-run.md'), 'utf8');
  var objectionLines = objections.map(function (objection) {
    return '### ' + objection.id + ' (' + objection.kind + ')\n\n' + objection.text + '\n\nBasis in the evidence: ' + objection.basis;
  });
  var parts = [
    draftingPrompt.trim(),
    '',
    '---',
    '## Your task in this call: answer the Challenger\'s re-check',
    '',
    'You are the drafting run. The Challenger\'s second pass — the re-check, scoped to the changes your first answers described — found problems in those changes. Answer EVERY objection below: accept it, accept it in part, or rebut it with evidence. An objection you leave unanswered is carried to a human decision as unanswered. An objection of kind "invention" means your change added a claim the frozen evidence does not support: answer it by removing the claim or by citing the evidence that supports it — never by restating the claim.',
    '',
    objectionLines.join('\n\n'),
    '',
    '---',
    '## The frozen customer evidence',
    '',
    frozenEvidenceText,
    '',
    '---',
    '## The customer intent package you drafted',
    '',
    packageText.trim(),
    MindCall.mindCallFormatInstructions('challenger-answers', [
      '- "answers": an array with EXACTLY ONE entry per objection above; each entry is an object with:',
      '  - "objection_id": the id of the objection it answers',
      '  - "disposition": "accepted", "accepted in part", or "rebutted"',
      '  - "response": the answer itself — what changes in the package (for accepted / accepted in part) or the evidence that defeats the objection (for rebutted)'
    ])
  ];
  return parts.join('\n');
}

/* Runs the re-check answers stage.
 *   context.runDir, context.projectRoot, context.mindMode,
 *   context.stubFixtureDir
 * Returns { outcome: 'answered', answers, answeredObjectionIds }
 * when the re-check raised objections and they were answered,
 * { outcome: 'not-needed' } when the re-check was clean (no call
 * issued), or a mind-call outcome object when no valid answer is
 * filed yet. Skips (idempotently) when the record already exists. */
function runAnswerChallengerRecheckObjectionsStage(context) {
  var recordPath = path.join(context.runDir, 'challenger-recheck-answers-record.json');
  if (fs.existsSync(recordPath)) {
    var existing = JSON.parse(fs.readFileSync(recordPath, 'utf8'));
    RunLog.logRunEvent(context.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-skipped',
      inputs: [recordPath], outputs: [existing.answers.length + ' answers'], outcome: 'skipped',
      detail: 'Re-check answers already filed: ' + existing.answers.length + ' answer(s) covering ' + existing.answeredObjectionIds.join(', ') + '.'
    });
    return { outcome: 'answered', answers: existing.answers, answeredObjectionIds: existing.answeredObjectionIds };
  }

  var recheckRecord = JSON.parse(fs.readFileSync(path.join(context.runDir, 'challenger-recheck-record.json'), 'utf8'));
  if (recheckRecord.verdict === 'clean' || recheckRecord.objections.length === 0) {
    RunLog.logRunEvent(context.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-skipped',
      inputs: ['challenger-recheck-record.json'], outputs: [], outcome: 'not-needed',
      detail: 'The re-check was clean: no objections to answer, so no call is issued.'
    });
    return { outcome: 'not-needed', answers: [], answeredObjectionIds: [] };
  }

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-started',
    inputs: ['challenger-recheck-record.json', 'frozen-evidence/', 'customer-intent-package.md'], outputs: [],
    outcome: 'ok', detail: 'The drafting run answers the re-check\'s objections, once — the re-check is bounded to one extra pass.'
  });

  var frozenEvidenceText = Freeze.readFrozenEvidenceText(context.runDir);
  var packageText = fs.readFileSync(path.join(context.runDir, 'customer-intent-package.md'), 'utf8');
  var promptText = assembleRecheckAnswersPrompt(context.projectRoot, frozenEvidenceText, packageText, recheckRecord.objections);
  var answer = MindCall.issueMindCallAndReadAnswer({
    runDir: context.runDir,
    callId: CALL_ID,
    promptText: promptText,
    schemaName: 'challenger-answers',
    mindMode: context.mindMode,
    stubFixtureDir: context.stubFixtureDir,
    agent: AGENT_NAME,
    stage: STAGE_NAME
  });
  if (answer.outcome !== 'answered') return answer;

  var answeredObjectionIds = answer.fields.answers.map(function (answerEntry) { return answerEntry.objection_id; });
  var record = { answers: answer.fields.answers, answeredObjectionIds: answeredObjectionIds };
  fs.writeFileSync(recordPath, JSON.stringify(record, null, 2) + '\n');

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-completed',
    inputs: ['mind-calls/' + CALL_ID + '.response.md'], outputs: [recordPath],
    outcome: 'answered',
    detail: 'Drafting run filed ' + record.answers.length + ' re-check answer(s) covering: ' + answeredObjectionIds.join(', ') + '. No further Challenger call is issued.'
  });
  return { outcome: 'answered', answers: record.answers, answeredObjectionIds: record.answeredObjectionIds };
}

module.exports = {
  assembleRecheckAnswersPrompt: assembleRecheckAnswersPrompt,
  runAnswerChallengerRecheckObjectionsStage: runAnswerChallengerRecheckObjectionsStage
};
