/*
 * runTargetTests.js — Act 2, stage 8: run the target's tests and
 * its pipeline after a patch (the builder's coding loop, Decision
 * Log P-006: patch → test → iterate on failure).
 *
 * Runs every test file under the target's tests/ folder as its own
 * process (so a failure in one file never hides another's result),
 * then the pipeline itself, capturing the coverage it now reports.
 * The stage does not judge: it returns the measurements, and the
 * runner decides whether the loop iterates or finishes.
 *
 * Plain node, no dependencies.
 */
'use strict';

var fs = require('node:fs');
var path = require('node:path');

var RunLog = require('../shared/logRunEvent.js');
var Reproduce = require('./reproducePipelineFailure.js');

var STAGE_NAME = 'runTargetTests';
var AGENT_NAME = 'builder-agent';

/* Lists the target's test files (tests/*.js), sorted by name. */
function listTargetTestFiles(targetDir) {
  var testsDir = path.join(targetDir, 'tests');
  if (!fs.existsSync(testsDir)) return [];
  return fs.readdirSync(testsDir)
    .filter(function (fileName) { return fileName.endsWith('.js'); })
    .sort()
    .map(function (fileName) { return path.join(testsDir, fileName); });
}

/* Runs the target's tests and pipeline for one build-loop round.
 *   context.runDir
 *   roundNumber, targetDir
 * Writes test-results-round-<n>.json and returns
 * { allTestsPassed, testResults, coverageAfter, pipelineOutput }
 * where testResults carries one entry per test file:
 * { file, exitCode, summaryLine }. */
function runTargetTestsStage(context, roundNumber, targetDir) {
  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-started',
    inputs: [targetDir], outputs: [], outcome: 'ok',
    detail: 'Running the target\'s tests and pipeline after the round ' + roundNumber + ' patch.'
  });

  var testResults = [];
  var allTestsPassed = true;
  listTargetTestFiles(targetDir).forEach(function (testFilePath) {
    var run = Reproduce.runNodeScript(testFilePath, targetDir);
    var summaryMatch = /(\d+) passed, (\d+) failed/.exec(run.outputText);
    var passed = run.exitCode === 0;
    if (!passed) allTestsPassed = false;
    testResults.push({
      file: path.relative(targetDir, testFilePath),
      exitCode: run.exitCode,
      summaryLine: summaryMatch ? summaryMatch[0] : '(no summary line in output)',
      outputText: run.outputText.trim()
    });
    RunLog.logRunEvent(context.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: 'test-file-run',
      inputs: [testFilePath], outputs: [summaryMatch ? summaryMatch[0] : 'exit ' + run.exitCode],
      outcome: passed ? 'passed' : 'failed',
      detail: 'Test file ' + path.relative(targetDir, testFilePath) + ': ' + (summaryMatch ? summaryMatch[0] : 'no summary line') + ' (exit ' + run.exitCode + ').'
    });
  });

  var pipelineRun = Reproduce.runNodeScript(path.join(targetDir, 'run.js'), targetDir);
  var coverageAfter = Reproduce.parseReportedCoverage(pipelineRun.outputText);

  var record = {
    round: roundNumber,
    allTestsPassed: allTestsPassed,
    testResults: testResults,
    coverageAfter: coverageAfter,
    pipelineOutput: pipelineRun.outputText.trim()
  };
  var recordPath = path.join(context.runDir, 'test-results-round-' + roundNumber + '.json');
  fs.writeFileSync(recordPath, JSON.stringify(record, null, 2) + '\n');

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-completed',
    inputs: [targetDir], outputs: [recordPath],
    outcome: allTestsPassed ? 'all-passed' : 'failures',
    detail: 'Round ' + roundNumber + ' tests: ' + (allTestsPassed ? 'every test file passed' : 'FAILURES present') +
      '; pipeline now reports coverage ' + (coverageAfter === null ? '(none)' : coverageAfter.toFixed(2) + 'x') + '.'
  });
  return record;
}

module.exports = {
  listTargetTestFiles: listTargetTestFiles,
  runTargetTestsStage: runTargetTestsStage
};
