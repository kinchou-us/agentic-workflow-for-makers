/*
 * diagnosePipelineFailure.js — Act 2, stage 6: diagnose the root
 * cause (the builder's coding loop, Decision Log P-006).
 *
 * The diagnosis is a mind call (schema 'diagnosis'): the prompt
 * carries the commitment record (what the fix must satisfy), the
 * reproduced pipeline output (the observed failure), and the target
 * source files as READING MATERIAL — the model reads the code as
 * text; the machinery keeps custody of the files. The root cause
 * the mind names is logged and carried into the patch call; it is a
 * claim the tests then verify, not a fact the machinery assumes.
 *
 * Plain node, no dependencies.
 */
'use strict';

var fs = require('node:fs');
var path = require('node:path');

var RunLog = require('../shared/logRunEvent.js');
var MindCall = require('../shared/issueMindCallAndReadAnswer.js');

var STAGE_NAME = 'diagnosePipelineFailure';
var AGENT_NAME = 'builder-agent';

/* Builds the diagnosis call's id for a build-loop round. */
function diagnosisCallIdForRound(roundNumber) {
  return roundNumber === 1 ? 'diagnosis' : 'diagnosis-round-' + roundNumber;
}

/* The target source files the diagnosis call reads, in reading
 * order. */
var TARGET_SOURCE_FILE_NAMES = ['extract.js', 'transform.js', 'coverage.js', 'run.js', 'seed.js'];

var TARGET_REPAIR_FILE_NAMES = TARGET_SOURCE_FILE_NAMES.concat('tests/run-tests.js');

/**
 * Check whether a repair can target an existing file in the pipeline inventory.
 * @param {string} targetDir - Root of the isolated pipeline copy.
 * @param {string} fileName - Exact target-relative name proposed by the diagnosis.
 * @returns {boolean} Whether the name resolves to the intended regular file.
 * @throws {Error} If filesystem access fails for a reason other than a missing path.
 */
function isRepairTargetFile(targetDir, fileName) {
  if (TARGET_REPAIR_FILE_NAMES.indexOf(fileName) === -1) return false;
  try {
    var root = fs.realpathSync(targetDir);
    var file = fs.realpathSync(path.join(root, fileName));
    var relative = path.relative(root, file);
    return relative === fileName && fs.statSync(file).isFile();
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return false;
    throw error;
  }
}

/* Assembles the diagnosis prompt: the commitment, the reproduced
 * failure output, any previous round's test output, and the target
 * sources as reading material. Returns the prompt text. */
function assembleDiagnosisPrompt(commitmentText, reproductionRecord, targetDir, previousRoundSummary) {
  var parts = [
    'You are the builder agent\'s mind: the engineering judgment inside the builder. The machinery has reproduced a failure in the target pipeline. Diagnose the ROOT CAUSE in the code — the specific mechanism, not the symptom.',
    '',
    '## The commitment you are building to',
    '',
    commitmentText.trim(),
    '',
    '## The reproduced failure (the target\'s own output, before any fix)',
    '',
    '```',
    reproductionRecord.pipelineOutput,
    '```',
    '',
    'Reported coverage before any fix: ' + reproductionRecord.coverageBefore + 'x.'
  ];
  if (previousRoundSummary) {
    parts.push(
      '',
      '## The previous round did not finish the job',
      '',
      previousRoundSummary,
      '',
      'Choose the file that resolves the remaining failed check. If the only failing check is tests/run-tests.js asserting the reproduced pre-fix result, and the new actual result matches the intended result established by the evidence, select "tests/run-tests.js". Update the obsolete assertion and any related expectations while retaining the coverage and data checks. Preserve the working production repair. If a behavior check still fails, diagnose that failure instead.'
    );
  }
  parts.push('', '## The target source files (reading material)', '');
  TARGET_SOURCE_FILE_NAMES.forEach(function (fileName) {
    var filePath = path.join(targetDir, fileName);
    if (!fs.existsSync(filePath)) return;
    parts.push('### ' + fileName, '', '```js', fs.readFileSync(filePath, 'utf8').trim(), '```', '');
  });
  var testsPath = path.join(targetDir, 'tests', 'run-tests.js');
  if (fs.existsSync(testsPath)) {
    parts.push('### tests/run-tests.js', '', '```js', fs.readFileSync(testsPath, 'utf8').trim(), '```', '');
  }
  parts.push(MindCall.mindCallFormatInstructions('diagnosis', [
    '- "root_cause": the specific mechanism causing the failure, naming the construct',
    '- "file": the exact target-relative heading of an existing file shown above, for example "transform.js" or "tests/run-tests.js". The target folder is already the pipeline directory. Do not add "src/pipeline-target/" or an absolute path.',
    '- "line_hint": where in that file the cause lives — the function or construct to look at',
    '- "evidence": what in the sources and the reproduced output proves this is the cause'
  ]));
  return parts.join('\n');
}

/* Runs the diagnosis stage for one build-loop round.
 *   context.runDir, context.mindMode, context.stubFixtureDir
 *   roundNumber, targetDir, previousRoundSummary (null on round 1)
 * Returns { outcome: 'filed', diagnosis } or a mind-call outcome
 * object, or { outcome: 'refused', problems } for an invalid repair file.
 * Skips per round when that round's diagnosis is filed. */
function runDiagnosePipelineFailureStage(context, roundNumber, targetDir, previousRoundSummary) {
  var callId = diagnosisCallIdForRound(roundNumber);
  var recordPath = path.join(context.runDir, 'diagnosis-round-' + roundNumber + '.json');
  if (fs.existsSync(recordPath)) {
    var existing = JSON.parse(fs.readFileSync(recordPath, 'utf8'));
    RunLog.logRunEvent(context.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-skipped',
      inputs: [recordPath], outputs: [existing.file], outcome: 'skipped',
      detail: 'Diagnosis for round ' + roundNumber + ' already filed: the fix belongs in ' + existing.file + '.'
    });
    return { outcome: 'filed', diagnosis: existing };
  }

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-started',
    inputs: ['commitment-record.md', 'reproduction-record.json', targetDir], outputs: [], outcome: 'ok',
    detail: 'Diagnosing the reproduced failure, round ' + roundNumber + ': the target sources go to the mind as reading material.'
  });

  var commitmentText = fs.readFileSync(path.join(context.runDir, 'commitment-record.md'), 'utf8');
  var reproductionRecord = JSON.parse(fs.readFileSync(path.join(context.runDir, 'reproduction-record.json'), 'utf8'));
  var promptText = assembleDiagnosisPrompt(commitmentText, reproductionRecord, targetDir, previousRoundSummary || null);
  var answer = MindCall.issueMindCallAndReadAnswer({
    runDir: context.runDir,
    callId: callId,
    promptText: promptText,
    schemaName: 'diagnosis',
    mindMode: context.mindMode,
    stubFixtureDir: context.stubFixtureDir,
    agent: AGENT_NAME,
    stage: STAGE_NAME
  });
  if (answer.outcome !== 'answered') return answer;

  if (!isRepairTargetFile(targetDir, answer.fields.file)) {
    var problem = 'Diagnosis selected "' + answer.fields.file + '". Expected an existing target-relative file such as "transform.js" or "tests/run-tests.js".';
    RunLog.logRunEvent(context.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: 'diagnosis-target-refused',
      inputs: ['mind-calls/' + callId + '.response.md'], outputs: [answer.fields.file],
      outcome: 'refused', detail: problem
    });
    return { outcome: 'refused', problems: [problem] };
  }

  fs.writeFileSync(recordPath, JSON.stringify(answer.fields, null, 2) + '\n');
  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-completed',
    inputs: ['mind-calls/' + callId + '.response.md'], outputs: [recordPath],
    outcome: 'diagnosed',
    detail: 'Root cause (round ' + roundNumber + '): ' + answer.fields.root_cause + ' The fix belongs in ' + answer.fields.file + ' (' + answer.fields.line_hint + ').'
  });
  return { outcome: 'filed', diagnosis: answer.fields };
}

module.exports = {
  isRepairTargetFile: isRepairTargetFile,
  diagnosisCallIdForRound: diagnosisCallIdForRound,
  assembleDiagnosisPrompt: assembleDiagnosisPrompt,
  runDiagnosePipelineFailureStage: runDiagnosePipelineFailureStage
};
