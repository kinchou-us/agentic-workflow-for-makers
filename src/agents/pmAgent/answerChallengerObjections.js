/*
 * answerChallengerObjections.js — Act 1, stage 9: the drafting run
 * answers the Challenger.
 *
 * Implements IntentGate Standard v1.2, "The panel" (Challenger):
 * the drafting run must answer every objection — disposition
 * accepted, accepted in part, or rebutted, with the answer's text
 * on file. An objection left unanswered blocks
 * a pass; that rule lives in computeGateVerdict.js, and this stage
 * records both the answers and which objection ids they cover so
 * the verdict machinery can check coverage without reading prose.
 *
 * The answers call's prompt: the drafting-run prompt file, the
 * frozen evidence, the package, and the objections themselves.
 *
 * Plain node, no dependencies.
 */
'use strict';

var fs = require('node:fs');
var path = require('node:path');

var RunLog = require('../shared/logRunEvent.js');
var MindCall = require('../shared/issueMindCallAndReadAnswer.js');
var Freeze = require('./freezeEvidenceAndJudgeReadiness.js');

var STAGE_NAME = 'answerChallengerObjections';
var AGENT_NAME = 'pm-agent';
var CALL_ID = 'challenger-answers';

/* Assembles the answers call's prompt. Returns the prompt text. */
function assembleAnswersPrompt(projectRoot, frozenEvidenceText, packageText, objections) {
  var draftingPrompt = fs.readFileSync(path.join(projectRoot, 'prompts', 'drafting-run.md'), 'utf8');
  var objectionLines = objections.map(function (objection) {
    return '### ' + objection.id + '\n\n' + objection.text + '\n\nBasis in the evidence: ' + objection.basis;
  });
  var parts = [
    draftingPrompt.trim(),
    '',
    '---',
    '## Your task in this call: answer the Challenger',
    '',
    'You are the drafting run. The Challenger has attacked the package you drafted. Answer EVERY objection below: accept it, accept it in part, or rebut it with evidence. An objection you leave unanswered blocks a pass — silence is not an answer.',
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

/* Runs the answers stage.
 *   context.runDir, context.projectRoot, context.mindMode,
 *   context.stubFixtureDir
 * Returns { outcome: 'answered', answers, answeredObjectionIds } or
 * a mind-call outcome object when no valid answer is filed yet.
 * Skips (idempotently) when the record already exists. */
function runAnswerChallengerObjectionsStage(context) {
  var recordPath = path.join(context.runDir, 'challenger-answers-record.json');
  if (fs.existsSync(recordPath)) {
    var existing = JSON.parse(fs.readFileSync(recordPath, 'utf8'));
    RunLog.logRunEvent(context.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-skipped',
      inputs: [recordPath], outputs: [existing.answers.length + ' answers'], outcome: 'skipped',
      detail: 'Challenger answers already filed: ' + existing.answers.length + ' answer(s) covering ' + existing.answeredObjectionIds.join(', ') + '.'
    });
    return { outcome: 'answered', answers: existing.answers, answeredObjectionIds: existing.answeredObjectionIds };
  }

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-started',
    inputs: ['challenger-record.json', 'frozen-evidence/', 'customer-intent-package.md'], outputs: [],
    outcome: 'ok', detail: 'The drafting run answers every Challenger objection.'
  });

  var challengerRecord = JSON.parse(fs.readFileSync(path.join(context.runDir, 'challenger-record.json'), 'utf8'));
  var frozenEvidenceText = Freeze.readFrozenEvidenceText(context.runDir);
  var packageText = fs.readFileSync(path.join(context.runDir, 'customer-intent-package.md'), 'utf8');
  var promptText = assembleAnswersPrompt(context.projectRoot, frozenEvidenceText, packageText, challengerRecord.objections);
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
    detail: 'Drafting run filed ' + record.answers.length + ' answer(s) covering: ' + answeredObjectionIds.join(', ') + '. Coverage itself is judged by the verdict machinery.'
  });
  return { outcome: 'answered', answers: record.answers, answeredObjectionIds: answeredObjectionIds };
}

module.exports = {
  assembleAnswersPrompt: assembleAnswersPrompt,
  runAnswerChallengerObjectionsStage: runAnswerChallengerObjectionsStage
};
