/*
 * receiveAndValidateHandoff.js — Act 2, stage 1: receive the
 * hand-off, and validate it on receipt.
 *
 * The hand-off contract (Decision Log P-001) is exactly two files:
 * the customer intent package and the gate report. No stage accepts
 * its input silently — every receiver validates on receipt (the
 * standing principle behind the negotiation design). This stage
 * refuses, loudly and with the problems named, when:
 *   - the hand-off folder does not hold EXACTLY the two contract
 *     files, or
 *   - the gate report's verdict line is not a PASS.
 *
 * Plain node, no dependencies.
 */
'use strict';

var fs = require('node:fs');
var path = require('node:path');

var RunLog = require('../shared/logRunEvent.js');

var STAGE_NAME = 'receiveAndValidateHandoff';
var AGENT_NAME = 'builder-agent';

var EXPECTED_HANDOFF_FILES = ['customer-intent-package.md', 'gate-report.md'];

/* Validates a hand-off folder's contents.
 *   fileNamesPresent — the file names in the folder
 *   gateReportText   — the gate report's text (when present)
 * Returns { valid, problems }. */
function validateHandoffContents(fileNamesPresent, gateReportText) {
  var problems = [];

  EXPECTED_HANDOFF_FILES.forEach(function (expectedFileName) {
    if (fileNamesPresent.indexOf(expectedFileName) === -1) {
      problems.push('the hand-off is missing ' + expectedFileName);
    }
  });
  fileNamesPresent.forEach(function (fileName) {
    if (EXPECTED_HANDOFF_FILES.indexOf(fileName) === -1) {
      problems.push('the hand-off carries an unexpected file: ' + fileName + ' (the contract is exactly two files)');
    }
  });
  if (gateReportText !== null && !/^\*\*Verdict: PASS\*\*$/m.test(gateReportText)) {
    problems.push('the gate report does not carry a PASS verdict line ("**Verdict: PASS**")');
  }

  return { valid: problems.length === 0, problems: problems };
}

/* Runs the hand-off receipt stage.
 *   context.runDir     — the builder run folder
 *   context.handoffDir — the hand-off folder to validate
 * Copies the two contract files into the run folder on success and
 * writes handoff-validation.json. Returns { valid, problems }.
 * Skips (idempotently) when a valid receipt is already filed. */
function runReceiveAndValidateHandoffStage(context) {
  var recordPath = path.join(context.runDir, 'handoff-validation.json');
  if (fs.existsSync(recordPath)) {
    var existing = JSON.parse(fs.readFileSync(recordPath, 'utf8'));
    RunLog.logRunEvent(context.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-skipped',
      inputs: [recordPath], outputs: [existing.valid ? 'valid' : 'invalid'], outcome: 'skipped',
      detail: 'Hand-off receipt already filed: ' + (existing.valid ? 'valid — exactly two files, gate verdict PASS.' : 'invalid — ' + existing.problems.join('; '))
    });
    return existing;
  }

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-started',
    inputs: [context.handoffDir], outputs: [], outcome: 'ok',
    detail: 'Receiving the hand-off and validating it on receipt: exactly two files, gate verdict PASS.'
  });

  var fileNamesPresent = fs.existsSync(context.handoffDir) ? fs.readdirSync(context.handoffDir) : [];
  var gateReportPath = path.join(context.handoffDir, 'gate-report.md');
  var gateReportText = fs.existsSync(gateReportPath) ? fs.readFileSync(gateReportPath, 'utf8') : null;
  var validation = validateHandoffContents(fileNamesPresent, gateReportText);

  if (validation.valid) {
    EXPECTED_HANDOFF_FILES.forEach(function (fileName) {
      fs.copyFileSync(path.join(context.handoffDir, fileName), path.join(context.runDir, fileName));
    });
  }
  fs.writeFileSync(recordPath, JSON.stringify(validation, null, 2) + '\n');

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: validation.valid ? 'stage-completed' : 'stage-failed',
    inputs: [context.handoffDir], outputs: [recordPath], outcome: validation.valid ? 'valid' : 'invalid',
    detail: validation.valid
      ? 'Hand-off valid: exactly the two contract files, and the gate report carries a PASS verdict. Both files copied into the run folder.'
      : 'Hand-off REFUSED: ' + validation.problems.join('; ')
  });
  return validation;
}

module.exports = {
  EXPECTED_HANDOFF_FILES: EXPECTED_HANDOFF_FILES,
  validateHandoffContents: validateHandoffContents,
  runReceiveAndValidateHandoffStage: runReceiveAndValidateHandoffStage
};
