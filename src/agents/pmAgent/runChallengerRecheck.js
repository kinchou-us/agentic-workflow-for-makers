/*
 * runChallengerRecheck.js — Act 1, stage 9b: the Challenger's
 * second pass (Decision log P-021, the bounded re-check).
 *
 * The verdict rule checks that every Challenger objection has an
 * answer on file — coverage, not quality. Run-002 proved the gap:
 * the drafting run's answer to OBJ-3 introduced a "monthly
 * operating review" that appears nowhere in the frozen evidence,
 * and that run's gate never saw it, because the Challenger had
 * already spoken. This stage closes it: after the answers are
 * filed, the Challenger reads the changes a second time — scoped
 * to the changes, at most one extra pass — and judges whether any
 * change invents a claim the evidence does not support, or breaks
 * the gate.
 *
 * What the re-check reads: the scored package, the frozen
 * evidence, and the drafting run's answers. The answers ARE the
 * changes: the revised package is written by the operator after
 * the verdict, so no revised file exists yet at this point in the
 * run, and the re-check judges the changes as the answers describe
 * them. The re-check never re-scores and never re-argues the first
 * objections; its verdict is 'clean' or 'objections', and its
 * objections carry a kind — 'invention' (a claim with no evidence)
 * or 'gate-break' (a change to a requirement, priority, or number
 * the evidence does not support).
 *
 * This stage files the re-check to <runDir>/challenger-recheck-
 * record.json. Answering its objections is the next stage; the
 * verdict machinery never reads this record (the re-check is a
 * safety net, not a re-score).
 *
 * Plain node, no dependencies.
 */
'use strict';

var fs = require('node:fs');
var path = require('node:path');

var RunLog = require('../shared/logRunEvent.js');
var MindCall = require('../shared/issueMindCallAndReadAnswer.js');
var Freeze = require('./freezeEvidenceAndJudgeReadiness.js');

var STAGE_NAME = 'runChallengerRecheck';
var AGENT_NAME = 'pm-agent';
var CALL_ID = 'challenger-recheck';

/* Assembles the re-check's sealed prompt: the re-check prompt file,
 * the drafting run's answers (the changes, as described), the
 * frozen evidence, the scored package, and the answer-shape footer.
 * Returns the prompt text. */
function assembleRecheckPrompt(projectRoot, frozenEvidenceText, packageText, answers) {
  var recheckPrompt = fs.readFileSync(path.join(projectRoot, 'prompts', 'challenger-recheck.md'), 'utf8');
  var answerLines = answers.map(function (answer) {
    return '### Answer to ' + answer.objection_id + ' (' + answer.disposition + ')\n\n' + answer.response;
  });
  var parts = [
    recheckPrompt.trim(),
    '',
    '---',
    '## The drafting run\'s answers — the changes, as described',
    '',
    'Each answer below says what changes in the package. Judge the changes, not the first objections.',
    '',
    answerLines.join('\n\n'),
    '',
    '---',
    '## The frozen customer evidence',
    '',
    frozenEvidenceText,
    '',
    '---',
    '## The customer intent package as scored',
    '',
    packageText.trim(),
    MindCall.mindCallFormatInstructions('challenger-recheck', [
      '- "verdict": "clean" when no change introduces an unsupported claim or breaks the gate, or "objections" when it does',
      '- "objections": an array; empty when the verdict is "clean". Each objection is an object with:',
      '  - "id": a short stable identifier, for example "ROBJ-1"',
      '  - "text": the objection itself — name the answer it strikes and the change it objects to',
      '  - "basis": one JSON string explaining the evidence or absence of evidence. If several sources apply, put them in that same string. Never use an array or object for "basis".',
      '    Example: "basis": "Artifact 1A describes the incident; Artifact 2 does not define the new metric."',
      '  - "kind": "invention" when the change adds a claim the frozen evidence does not support, or "gate-break" when the change alters a requirement, priority, or number in a way the evidence does not support'
    ])
  ];
  return parts.join('\n');
}

/* Runs the re-check stage.
 *   context.runDir, context.projectRoot, context.mindMode,
 *   context.stubFixtureDir
 * Returns { outcome: 'filed', verdict, objections } or a mind-call
 * outcome object when no valid answer is filed yet.
 * Skips (idempotently) when the record already exists. */
function runChallengerRecheckStage(context) {
  var recordPath = path.join(context.runDir, 'challenger-recheck-record.json');
  if (fs.existsSync(recordPath)) {
    var existing = JSON.parse(fs.readFileSync(recordPath, 'utf8'));
    RunLog.logRunEvent(context.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-skipped',
      inputs: [recordPath], outputs: [existing.verdict], outcome: 'skipped',
      detail: 'Challenger re-check already filed: verdict ' + existing.verdict +
        (existing.objections.length ? ' (' + existing.objections.length + ' objection(s))' : ' (no objections).')
    });
    return { outcome: 'filed', verdict: existing.verdict, objections: existing.objections };
  }

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-started',
    inputs: ['prompts/challenger-recheck.md', 'challenger-answers-record.json', 'frozen-evidence/', 'customer-intent-package.md'], outputs: [],
    outcome: 'ok', detail: 'The Challenger reads the changes a second time, scoped to what the answers describe.'
  });

  var answersRecord = JSON.parse(fs.readFileSync(path.join(context.runDir, 'challenger-answers-record.json'), 'utf8'));
  var frozenEvidenceText = Freeze.readFrozenEvidenceText(context.runDir);
  var packageText = fs.readFileSync(path.join(context.runDir, 'customer-intent-package.md'), 'utf8');
  var promptText = assembleRecheckPrompt(context.projectRoot, frozenEvidenceText, packageText, answersRecord.answers);
  var answer = MindCall.issueMindCallAndReadAnswer({
    runDir: context.runDir,
    callId: CALL_ID,
    promptText: promptText,
    schemaName: 'challenger-recheck',
    mindMode: context.mindMode,
    stubFixtureDir: context.stubFixtureDir,
    agent: AGENT_NAME,
    stage: STAGE_NAME
  });
  if (answer.outcome !== 'answered') return answer;

  var record = { verdict: answer.fields.verdict, objections: answer.fields.objections };
  fs.writeFileSync(recordPath, JSON.stringify(record, null, 2) + '\n');

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-completed',
    inputs: ['mind-calls/' + CALL_ID + '.response.md'], outputs: [recordPath],
    outcome: record.verdict,
    detail: 'Challenger re-check filed: verdict ' + record.verdict +
      (record.objections.length ? ' — ' + record.objections.map(function (objection) { return objection.id + ' (' + objection.kind + ')'; }).join(', ') : ' — no new objections.')
  });
  return { outcome: 'filed', verdict: record.verdict, objections: record.objections };
}

module.exports = {
  assembleRecheckPrompt: assembleRecheckPrompt,
  runChallengerRecheckStage: runChallengerRecheckStage
};
