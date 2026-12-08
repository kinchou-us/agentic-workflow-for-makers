/*
 * runChallengerReview.js — Act 1, stage 8: the Challenger.
 *
 * Implements IntentGate Standard v1.2, "The panel" (Challenger): a
 * non-scoring seat that attacks the package — a hostile, specific
 * read of the evidence against the package and the requirements
 * against each other. The Challenger's call is sealed like the
 * seats': the challenger prompt file, the frozen evidence, and the
 * package, nothing else.
 *
 * This stage files the objections to <runDir>/challenger-record.json.
 * Answering them is the next stage; an objection with no answer
 * blocks a pass, and that rule lives in computeGateVerdict.js.
 *
 * Plain node, no dependencies.
 */
'use strict';

var fs = require('node:fs');
var path = require('node:path');

var RunLog = require('../shared/logRunEvent.js');
var MindCall = require('../shared/issueMindCallAndReadAnswer.js');
var Freeze = require('./freezeEvidenceAndJudgeReadiness.js');

var STAGE_NAME = 'runChallengerReview';
var AGENT_NAME = 'pm-agent';
var CALL_ID = 'challenger';

/* Assembles the Challenger's sealed prompt: the challenger prompt
 * file, the frozen evidence, the package, and the answer-shape
 * footer. Returns the prompt text. */
function assembleChallengerPrompt(projectRoot, frozenEvidenceText, packageText) {
  var challengerPrompt = fs.readFileSync(path.join(projectRoot, 'prompts', 'challenger.md'), 'utf8');
  var parts = [
    challengerPrompt.trim(),
    '',
    '---',
    '## The frozen customer evidence',
    '',
    frozenEvidenceText,
    '',
    '---',
    '## The customer intent package under attack',
    '',
    packageText.trim(),
    MindCall.mindCallFormatInstructions('challenger', [
      '- "objections": an array; each objection is an object with:',
      '  - "id": a short stable identifier, for example "OBJ-1"',
      '  - "text": the attack itself, at a specific point — name the package section or requirement it strikes, and state the strongest form of the failure it could cause',
      '  - "basis": one JSON string citing the frozen evidence and its relevant wording. If several sources apply, put them in that same string. Never use an array or object for "basis".',
      '    Example: "basis": "Artifact 1A: revenue was corrected in the meeting; Artifact 2: the same report was flagged in the message thread."'
    ])
  ];
  return parts.join('\n');
}

/* Runs the Challenger stage.
 *   context.runDir, context.projectRoot, context.mindMode,
 *   context.stubFixtureDir
 * Returns { outcome: 'filed', objections } or a mind-call outcome
 * object when no valid answer is filed yet.
 * Skips (idempotently) when the record already exists. */
function runChallengerReviewStage(context) {
  var recordPath = path.join(context.runDir, 'challenger-record.json');
  if (fs.existsSync(recordPath)) {
    var existing = JSON.parse(fs.readFileSync(recordPath, 'utf8'));
    RunLog.logRunEvent(context.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-skipped',
      inputs: [recordPath], outputs: [existing.objections.length + ' objections'], outcome: 'skipped',
      detail: 'Challenger record already filed: ' + existing.objections.length + ' objection(s).'
    });
    return { outcome: 'filed', objections: existing.objections };
  }

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-started',
    inputs: ['prompts/challenger.md', 'frozen-evidence/', 'customer-intent-package.md'], outputs: [],
    outcome: 'ok', detail: 'The Challenger attacks the package against the frozen evidence.'
  });

  var frozenEvidenceText = Freeze.readFrozenEvidenceText(context.runDir);
  var packageText = fs.readFileSync(path.join(context.runDir, 'customer-intent-package.md'), 'utf8');
  var promptText = assembleChallengerPrompt(context.projectRoot, frozenEvidenceText, packageText);
  var answer = MindCall.issueMindCallAndReadAnswer({
    runDir: context.runDir,
    callId: CALL_ID,
    promptText: promptText,
    schemaName: 'challenger',
    mindMode: context.mindMode,
    stubFixtureDir: context.stubFixtureDir,
    agent: AGENT_NAME,
    stage: STAGE_NAME
  });
  if (answer.outcome !== 'answered') return answer;

  var record = { objections: answer.fields.objections };
  fs.writeFileSync(recordPath, JSON.stringify(record, null, 2) + '\n');

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-completed',
    inputs: ['mind-calls/' + CALL_ID + '.response.md'], outputs: [recordPath],
    outcome: 'filed',
    detail: 'Challenger filed ' + record.objections.length + ' objection(s): ' + record.objections.map(function (objection) { return objection.id; }).join(', ') + '.'
  });
  return { outcome: 'filed', objections: record.objections };
}

module.exports = {
  assembleChallengerPrompt: assembleChallengerPrompt,
  runChallengerReviewStage: runChallengerReviewStage
};
