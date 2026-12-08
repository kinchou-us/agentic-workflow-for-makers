/*
 * reproducePipelineFailure.js — Act 2, stage 5: reproduce the
 * failure before touching anything (the builder's coding loop,
 * Decision Log P-006: load the contract → run the target and
 * REPRODUCE the failure → diagnose → patch → test → verify).
 *
 * Runs the target pipeline's entry point (run.js) as a child
 * process and reads the coverage figure it reports. The "before"
 * number is a measurement, not an assumption: it comes from the
 * target's own output.
 *
 * Plain node, no dependencies.
 */
'use strict';

var childProcess = require('node:child_process');
var fs = require('node:fs');
var path = require('node:path');

var RunLog = require('../shared/logRunEvent.js');

var STAGE_NAME = 'reproducePipelineFailure';
var AGENT_NAME = 'builder-agent';

/* Extracts the reported coverage multiple from pipeline output
 * text: the line "Pipeline coverage: 2.90x" yields 2.9. Returns
 * null when no coverage line is present. */
function parseReportedCoverage(pipelineOutputText) {
  var match = /Pipeline coverage:\s*([0-9]+(?:\.[0-9]+)?)x/.exec(pipelineOutputText);
  return match ? parseFloat(match[1]) : null;
}

/* Runs a node script in a working folder and captures its combined
 * output. Returns { exitCode, outputText }. */
function runNodeScript(scriptPath, workingDir) {
  var result = childProcess.spawnSync(process.execPath, [scriptPath], {
    cwd: workingDir,
    encoding: 'utf8'
  });
  return {
    exitCode: result.status === null ? 1 : result.status,
    outputText: (result.stdout || '') + (result.stderr || '')
  };
}

/* Runs the reproduction stage against a target folder.
 *   context.runDir
 *   targetDir — the pipeline target COPY this run builds against
 * Writes reproduction-record.json on first success.
 * Returns { coverageBefore, record }. */
function runReproducePipelineFailureStage(context, targetDir) {
  var recordPath = path.join(context.runDir, 'reproduction-record.json');
  if (fs.existsSync(recordPath)) {
    var existing = JSON.parse(fs.readFileSync(recordPath, 'utf8'));
    RunLog.logRunEvent(context.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-skipped',
      inputs: [recordPath], outputs: ['coverage ' + existing.coverageBefore], outcome: 'skipped',
      detail: 'The failure was already reproduced on record: coverage ' + existing.coverageBefore + 'x before any fix.'
    });
    return { coverageBefore: existing.coverageBefore, record: existing };
  }

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-started',
    inputs: [targetDir], outputs: [], outcome: 'ok',
    detail: 'Running the target pipeline as-is to reproduce the failure and measure the "before" number.'
  });

  var run = runNodeScript(path.join(targetDir, 'run.js'), targetDir);
  var coverageBefore = parseReportedCoverage(run.outputText);
  if (coverageBefore === null) {
    RunLog.logRunEvent(context.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-failed',
      inputs: [targetDir], outputs: [run.outputText.trim().split('\n').pop() || ''],
      outcome: 'failed',
      detail: 'The target pipeline produced no coverage line to measure; reproduction cannot proceed. Output tail: ' + run.outputText.trim().split('\n').slice(-3).join(' | ')
    });
    throw new Error('reproducePipelineFailure: the target pipeline reported no coverage figure');
  }

  var record = {
    coverageBefore: coverageBefore,
    pipelineOutput: run.outputText.trim(),
    reproducedAt: new Date().toISOString()
  };
  fs.writeFileSync(recordPath, JSON.stringify(record, null, 2) + '\n');

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-completed',
    inputs: [targetDir], outputs: [recordPath], outcome: 'reproduced',
    detail: 'Failure reproduced: the pipeline reports coverage ' + coverageBefore.toFixed(2) + 'x on the stored extract. This is the "before" number.'
  });
  return { coverageBefore: coverageBefore, record: record };
}

module.exports = {
  parseReportedCoverage: parseReportedCoverage,
  runNodeScript: runNodeScript,
  runReproducePipelineFailureStage: runReproducePipelineFailureStage
};
