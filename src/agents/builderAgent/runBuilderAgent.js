/*
 * runBuilderAgent.js — the builder agent runner (Act 2).
 *
 * Orchestrates the builder agent's stages over one run folder, in
 * order (the stage numbers match the stage files' own headers):
 *
 *   1     receive + validate the hand-off (exactly two files, PASS)
 *   2–4   the negotiation: engineering assessment (2) ⇄ product
 *         response (3), run by the negotiation stage (4) — ≤ 2 rounds
 *         → commitment, decline, or escalation record
 *   5     reproduce the failure (measure the "before" number)
 *   6–8   the coding loop (≤ 3 rounds): diagnose (6) → patch (7)
 *         → test (8)
 *   9     verify the backfill over the stored extract
 *   10    the build report (requirement → code → test)
 *   final [when asked] open the draft pull request (P-019; merge
 *         stays human, always)
 *
 * The builder works on a COPY of its target: --target names the
 * copy, never the project's fixture. Resumability matches the PM
 * agent's: stages skip work whose outputs already exist, and a mind
 * call with no answer filed stops the run cleanly (AWAITING_MIND in
 * in-session mode; the stub provider answers in stub mode).
 *
 * Usage:
 *   node runBuilderAgent.js --handoff <handoffFolder> [--target <targetCopyFolder>]
 *                           --run-dir <runFolder> --mind stub|in-session
 *                           [--stub-fixtures <folder>]
 *                           [--pull-request-branch <branch>
 *                            --pull-request-title "<title>"
 *                            --owner kinchou-us --repo ai-product-engineering
 *                            --repository-path-prefix src/pipeline-target
 *                            --sync-record <path>]
 *
 * The last line of output is a machine-readable summary:
 *   RUN SUMMARY: { ...json... }
 *
 * Plain node, no dependencies.
 */
'use strict';

var fs = require('node:fs');
var os = require('node:os');
var path = require('node:path');

var RunLog = require('../shared/logRunEvent.js');
var ReceiveHandoff = require('./receiveAndValidateHandoff.js');
var Negotiation = require('./runNegotiation.js');
var Reproduce = require('./reproducePipelineFailure.js');
var Diagnose = require('./diagnosePipelineFailure.js');
var ApplyPatch = require('./applyPatchToTarget.js');
var RunTargetTests = require('./runTargetTests.js');
var VerifyBackfill = require('./verifyBackfillAndCoverage.js');
var BuildReport = require('./writeBuildReport.js');
var DraftPullRequest = require('./createDraftPullRequest.js');

var AGENT_NAME = 'builder-agent';
var MAX_BUILD_LOOP_ROUNDS = 3;

/* Reads a '--name value' pair from the argument list. Throws when
 * the flag is absent and no fallback is given. */
function readArgument(argv, flagName, fallbackValue) {
  var index = argv.indexOf(flagName);
  if (index === -1 || index + 1 >= argv.length) {
    if (fallbackValue !== undefined) return fallbackValue;
    throw new Error('Missing required argument: ' + flagName);
  }
  return argv[index + 1];
}

/* Prints the run summary as the final line and returns it. */
function printRunSummary(summary) {
  console.log('RUN SUMMARY: ' + JSON.stringify(summary));
  return summary;
}

/* Stops the run for a mind call that has no valid answer yet. */
function stopForMindCall(runDir, outcomeObject, stageName) {
  var status = outcomeObject.outcome === 'awaiting' ? 'AWAITING_MIND' : 'MIND_CALL_' + String(outcomeObject.outcome).toUpperCase();
  RunLog.logRunEvent(runDir, {
    agent: AGENT_NAME, stage: 'runBuilderAgent', event: 'run-stopped',
    inputs: [stageName], outputs: [], outcome: status,
    detail: 'Run stopped at stage ' + stageName + ': a mind call has no valid answer filed (' + outcomeObject.outcome + '). File the answer and re-run the same command.'
  });
  return printRunSummary({ status: status, stoppedAtStage: stageName });
}

/* Stages the fixed target copy's changed files at their repository
 * paths, in a fresh folder under the system temp dir: the push
 * snapshot's source. Carries transform.js, the machinery-generated
 * regression test, and any other target test file a patch round
 * replaced (for example an updated suite) — the complete fixed
 * target state for the files the loop touched.
 * Returns { stagingDir, repositoryPaths }. */
function stageTargetFilesForPullRequest(targetDir, repositoryPathPrefix, runDir) {
  var stagingDir = fs.mkdtempSync(path.join(os.tmpdir(), 'builder-pr-staging-'));
  var repositoryPaths = [];
  var relativePathsToStage = [];

  /* Every patch round's file, from the filed patch records. */
  fs.readdirSync(runDir).forEach(function (entryName) {
    var patchMatch = /^patch-round-\d+\.json$/.exec(entryName);
    if (!patchMatch) return;
    var patch = JSON.parse(fs.readFileSync(path.join(runDir, entryName), 'utf8'));
    if (relativePathsToStage.indexOf(patch.file) === -1) relativePathsToStage.push(patch.file);
  });
  var regressionRelativePath = path.join('tests', ApplyPatch.REGRESSION_TEST_FILE_NAME);
  if (fs.existsSync(path.join(targetDir, regressionRelativePath)) &&
      relativePathsToStage.indexOf(regressionRelativePath) === -1) {
    relativePathsToStage.push(regressionRelativePath);
  }

  relativePathsToStage.forEach(function (relativePath) {
    var repositoryPath = repositoryPathPrefix + '/' + relativePath.split(path.sep).join('/');
    var stagedPath = path.join(stagingDir, repositoryPath);
    fs.mkdirSync(path.dirname(stagedPath), { recursive: true });
    fs.copyFileSync(path.join(targetDir, relativePath), stagedPath);
    repositoryPaths.push(repositoryPath);
  });
  return { stagingDir: stagingDir, repositoryPaths: repositoryPaths };
}

/* Runs the whole builder agent over one run folder. Returns the
 * summary object (also printed as the final line). */
function runBuilderAgent(argv) {
  var handoffDir = path.resolve(readArgument(argv, '--handoff'));
  var targetArgument = readArgument(argv, '--target', null);
  var targetDir = targetArgument ? path.resolve(targetArgument) : null;
  var runDir = path.resolve(readArgument(argv, '--run-dir'));
  var mindMode = readArgument(argv, '--mind');
  var stubFixtureDir = readArgument(argv, '--stub-fixtures', null);
  var pullRequestBranch = readArgument(argv, '--pull-request-branch', null);
  var pullRequestTitle = readArgument(argv, '--pull-request-title', null);
  var owner = readArgument(argv, '--owner', 'kinchou-us');
  var repo = readArgument(argv, '--repo', 'ai-product-engineering');
  var repositoryPathPrefix = readArgument(argv, '--repository-path-prefix', 'src/pipeline-target');
  var syncRecordPath = readArgument(argv, '--sync-record', null);
  var projectRoot = path.resolve(__dirname, '..', '..', '..');

  if (mindMode !== 'stub' && mindMode !== 'in-session') {
    throw new Error('--mind must be "stub" or "in-session", found: ' + mindMode);
  }
  if (mindMode === 'stub' && !stubFixtureDir) {
    throw new Error('--mind stub requires --stub-fixtures <folder>');
  }
  fs.mkdirSync(runDir, { recursive: true });
  var contextPath = path.join(runDir, 'run-context.json');
  if (!fs.existsSync(contextPath)) {
    fs.writeFileSync(contextPath, JSON.stringify({
      runId: path.basename(runDir),
      agent: AGENT_NAME,
      mindMode: mindMode
    }, null, 2) + '\n');
  }

  var context = {
    runDir: runDir,
    projectRoot: projectRoot,
    handoffDir: handoffDir,
    mindMode: mindMode,
    stubFixtureDir: stubFixtureDir ? path.resolve(stubFixtureDir) : null
  };

  RunLog.logRunEvent(runDir, {
    agent: AGENT_NAME, stage: 'runBuilderAgent', event: 'run-started',
    inputs: [handoffDir, 'mind mode: ' + mindMode], outputs: [runDir],
    outcome: 'ok',
    detail: 'Builder agent run started (mind mode: ' + mindMode + '). Negotiation runs before a target is needed.'
  });

  /* Stage 1 — receive + validate the hand-off. */
  var receipt = ReceiveHandoff.runReceiveAndValidateHandoffStage(context);
  if (!receipt.valid) {
    RunLog.logRunEvent(runDir, {
      agent: AGENT_NAME, stage: 'runBuilderAgent', event: 'run-stopped',
      inputs: ['handoff-validation.json'], outputs: [], outcome: 'handoff-refused',
      detail: 'Run stopped: the hand-off was refused on receipt — ' + receipt.problems.join('; ')
    });
    return printRunSummary({ status: 'HANDOFF_REFUSED', problems: receipt.problems });
  }

  /* Stages 2–4 — the negotiation. */
  var negotiation = Negotiation.runNegotiationStage(context);
  if (negotiation.outcome === 'declined') {
    RunLog.logRunEvent(runDir, {
      agent: AGENT_NAME, stage: 'runBuilderAgent', event: 'run-stopped',
      inputs: ['declined-commitment.md'], outputs: [], outcome: 'declined', detail: negotiation.reason
    });
    return printRunSummary({ status: 'DECLINED', reason: negotiation.reason });
  }
  if (negotiation.outcome !== 'converged' && negotiation.outcome !== 'escalated') {
    return stopForMindCall(runDir, negotiation, 'runNegotiation');
  }
  if (negotiation.outcome === 'escalated') {
    RunLog.logRunEvent(runDir, {
      agent: AGENT_NAME, stage: 'runBuilderAgent', event: 'run-stopped',
      inputs: [], outputs: [], outcome: 'escalated',
      detail: 'Run stopped: the negotiation escalated to human arbitration. No build happens without a commitment record.'
    });
    return printRunSummary({ status: 'ESCALATED', reason: negotiation.reason || 'see escalation-record.md' });
  }

  /* A target is needed only after engineering has authorized a build. */
  if (!targetDir || !fs.existsSync(targetDir) || !fs.statSync(targetDir).isDirectory()) {
    var targetProblem = targetDir
      ? 'Target folder does not exist or is not a directory: ' + targetDir
      : 'Provide --target with a working copy of the pipeline to start the committed build.';
    RunLog.logRunEvent(runDir, {
      agent: AGENT_NAME, stage: 'runBuilderAgent', event: 'run-stopped',
      inputs: ['commitment-record.md'], outputs: [], outcome: 'target-required', detail: targetProblem
    });
    return printRunSummary({ status: 'TARGET_REQUIRED', reason: targetProblem });
  }

  /* Stage 5 — reproduce the failure. */
  var reproduction = Reproduce.runReproducePipelineFailureStage(context, targetDir);

  /* Stages 6–8 — the coding loop: diagnose → patch → test,
   * at most MAX_BUILD_LOOP_ROUNDS rounds, then escalate. */
  var roundsUsed = 0;
  var finalTestRecord = null;
  var previousRoundSummary = null;
  var buildSucceeded = false;

  /* On a resumed run, count the rounds already completed so the
   * loop continues where it stopped instead of restarting. */
  while (roundsUsed < MAX_BUILD_LOOP_ROUNDS &&
         fs.existsSync(path.join(runDir, 'test-results-round-' + (roundsUsed + 1) + '.json'))) {
    roundsUsed += 1;
    finalTestRecord = JSON.parse(fs.readFileSync(path.join(runDir, 'test-results-round-' + roundsUsed + '.json'), 'utf8'));
  }
  if (finalTestRecord && finalTestRecord.allTestsPassed) buildSucceeded = true;
  if (!buildSucceeded && finalTestRecord) {
    /* Resuming after a failed round: rebuild the failure summary
     * the next diagnosis needs from the filed records. */
    var lastPatch = JSON.parse(fs.readFileSync(path.join(runDir, 'patch-round-' + roundsUsed + '.json'), 'utf8'));
    previousRoundSummary = 'Round ' + roundsUsed + ' patch was applied to ' + lastPatch.file +
      ', but the tests did not all pass. Diagnose what remains — including whether an existing test pins the OLD (broken) behavior and itself needs updating as part of the fix.\n\n' +
      finalTestRecord.testResults
        .filter(function (testResult) { return testResult.exitCode !== 0; })
        .map(function (testResult) { return 'Test file ' + testResult.file + ' failed:\n' + testResult.outputText; })
        .join('\n\n');
  }

  while (!buildSucceeded && roundsUsed < MAX_BUILD_LOOP_ROUNDS) {
    var roundNumber = roundsUsed + 1;

    var diagnosisResult = Diagnose.runDiagnosePipelineFailureStage(context, roundNumber, targetDir, previousRoundSummary);
    if (diagnosisResult.outcome === 'refused') {
      return printRunSummary({ status: 'DIAGNOSIS_TARGET_REFUSED', problems: diagnosisResult.problems });
    }
    if (diagnosisResult.outcome !== 'filed') return stopForMindCall(runDir, diagnosisResult, 'diagnosePipelineFailure');

    var patchResult = ApplyPatch.runApplyPatchToTargetStage(context, roundNumber, diagnosisResult.diagnosis, targetDir);
    if (patchResult.outcome === 'refused') {
      RunLog.logRunEvent(runDir, {
        agent: AGENT_NAME, stage: 'runBuilderAgent', event: 'run-stopped',
        inputs: ['patch-round-' + roundNumber + '.json'], outputs: [], outcome: 'patch-refused',
        detail: 'Run stopped: the round ' + roundNumber + ' patch was refused — ' + patchResult.problems.join('; ')
      });
      return printRunSummary({ status: 'PATCH_REFUSED', problems: patchResult.problems });
    }
    if (patchResult.outcome !== 'applied') return stopForMindCall(runDir, patchResult, 'applyPatchToTarget');

    finalTestRecord = RunTargetTests.runTargetTestsStage(context, roundNumber, targetDir);
    roundsUsed = roundNumber;

    if (finalTestRecord.allTestsPassed) {
      buildSucceeded = true;
    } else {
      var failingSummary = finalTestRecord.testResults
        .filter(function (testResult) { return testResult.exitCode !== 0; })
        .map(function (testResult) {
          return 'Test file ' + testResult.file + ' failed:\n' + testResult.outputText;
        })
        .join('\n\n');
      previousRoundSummary = 'Round ' + roundNumber + ' patch was applied to ' + patchResult.patch.file +
        ', but the tests did not all pass. Diagnose what remains — including whether an existing test pins the OLD (broken) behavior and itself needs updating as part of the fix.\n\n' + failingSummary;
      RunLog.logRunEvent(runDir, {
        agent: AGENT_NAME, stage: 'runBuilderAgent', event: 'build-loop-iterating',
        inputs: ['test-results-round-' + roundNumber + '.json'], outputs: [], outcome: 'iterating',
        detail: 'Round ' + roundNumber + ' did not finish the job; the loop iterates (round ' + (roundNumber + 1) + ' of at most ' + MAX_BUILD_LOOP_ROUNDS + ').'
      });
    }
  }

  if (!buildSucceeded) {
    RunLog.logRunEvent(runDir, {
      agent: AGENT_NAME, stage: 'runBuilderAgent', event: 'run-stopped',
      inputs: [], outputs: [], outcome: 'escalated-to-human',
      detail: 'Run stopped: the build loop used all ' + MAX_BUILD_LOOP_ROUNDS + ' rounds without a green test run. Escalating to the human, per the loop\'s hard cap.'
    });
    return printRunSummary({ status: 'ESCALATED_TO_HUMAN', roundsUsed: roundsUsed });
  }

  /* Stage 9 — verify the backfill. */
  var verification = VerifyBackfill.runVerifyBackfillAndCoverageStage(context, targetDir);
  if (!verification.verified) {
    RunLog.logRunEvent(runDir, {
      agent: AGENT_NAME, stage: 'runBuilderAgent', event: 'run-stopped',
      inputs: ['backfill-verification.json'], outputs: [], outcome: 'verification-failed',
      detail: 'Run stopped: the tests pass but the backfill does not verify — the fix is not done.'
    });
    return printRunSummary({ status: 'VERIFICATION_FAILED', verification: verification });
  }

  /* Stage 10 — the build report. */
  var buildReportPath = BuildReport.runWriteBuildReportStage(context, roundsUsed);

  /* Final stage — the draft pull request, when asked. */
  var pullRequestRecord = null;
  if (pullRequestBranch) {
    if (!pullRequestTitle) throw new Error('--pull-request-branch requires --pull-request-title');
    var staged = stageTargetFilesForPullRequest(targetDir, repositoryPathPrefix, runDir);
    var buildReportText = fs.readFileSync(buildReportPath, 'utf8');
    pullRequestRecord = DraftPullRequest.createDraftPullRequest({
      runDir: runDir,
      owner: owner,
      repo: repo,
      branchName: pullRequestBranch,
      baseBranch: 'main',
      pullRequestTitle: pullRequestTitle,
      pullRequestBody: buildReportText,
      stagingSourceDir: staged.stagingDir,
      repositoryPaths: staged.repositoryPaths,
      syncRecordPath: syncRecordPath ? path.resolve(syncRecordPath) : null
    });
  }

  RunLog.logRunEvent(runDir, {
    agent: AGENT_NAME, stage: 'runBuilderAgent', event: 'run-completed',
    inputs: ['backfill-verification.json'], outputs: ['build-report.md'],
    outcome: 'built',
    detail: 'Build complete: coverage ' + reproduction.coverageBefore.toFixed(2) + 'x → ' +
      (finalTestRecord.coverageAfter === null ? '(unmeasured)' : finalTestRecord.coverageAfter.toFixed(2) + 'x') +
      ' in ' + roundsUsed + ' round(s); backfill verified.' +
      (pullRequestRecord ? ' Draft PR: ' + pullRequestRecord.pullRequestUrl : '')
  });
  return printRunSummary({
    status: 'COMPLETE',
    coverageBefore: reproduction.coverageBefore,
    coverageAfter: finalTestRecord.coverageAfter,
    roundsUsed: roundsUsed,
    buildReport: buildReportPath,
    pullRequestUrl: pullRequestRecord ? pullRequestRecord.pullRequestUrl : null
  });
}

if (require.main === module) {
  try {
    runBuilderAgent(process.argv.slice(2));
  } catch (err) {
    console.error('runBuilderAgent failed: ' + err.message);
    process.exit(1);
  }
}

module.exports = { runBuilderAgent: runBuilderAgent };
