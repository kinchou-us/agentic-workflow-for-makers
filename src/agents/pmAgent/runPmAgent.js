/*
 * runPmAgent.js — the PM agent runner (Act 1).
 *
 * Orchestrates the PM agent's stages over one run folder, in order
 * (the stage numbers match the stage files' own headers):
 *
 *   1  classify intake → choose the lane
 *   2  collect evidence (the harvest)
 *   3  freeze evidence → readiness verdict (refuses drafting if short)
 *   4  draft the customer intent package (mind call)
 *   5  validate the package against the template (mechanical)
 *   6  Right Problem pre-gate (issues the four sealed seat calls;
 *      the seats themselves are data — panelSeats.js)
 *   7  scoring panel record
 *   8  Challenger review
 *   9  the drafting run's answers to the Challenger
 *   9b Challenger re-check (P-021): one sealed second pass,
 *      scoped to the changes the answers describe
 *   9c the drafting run's answers to the re-check, once
 *   10 gate verdict (computed, mechanically)
 *   10b human decision (P-021): when the re-check found anything,
 *       a human decides before confirmation — proceed, or return
 *       to discovery. No third Challenger call.
 *   11 customer confirmation (the run parks until explicitly confirmed)
 *   12 gate report → hand-off (exactly two files) on PASS + confirmed
 *
 * The lane routes what happens after stage 5 (IntentGate Standard
 * v1.3, "The lane routes discovery"): on the fast lane, stages
 * 6–10 are skipped and the traceability spot-check runs instead,
 * then a light gate report is written and the run proceeds to
 * stage 11 as normal. A failed spot-check escalates the package
 * to the full gate (stages 6–10 run). The full-gate path is
 * unchanged by the branch.
 *
 * Resumability: every stage skips work whose outputs already exist
 * and validate, so re-running the same command continues where the
 * last invocation stopped. With mind mode 'in-session', a mind call
 * with no answer filed stops the run cleanly with status
 * AWAITING_MIND; file the answer (a response file under
 * <runDir>/mind-calls/) and re-run. With '--mind stub', the stub
 * provider files canned answers behind the same adapter.
 *
 * Usage:
 *   node runPmAgent.js --use-case <useCaseFolder> --run-dir <runFolder>
 *                      --mind stub|in-session [--stub-fixtures <folder>]
 *                      [--mock-base-url http://127.0.0.1:4731]
 *                      [--evidence-version v1]
 *                      [--standard-version "IntentGate Standard v1.3"]
 *
 * The last line of output is a machine-readable summary:
 *   RUN SUMMARY: { ...json... }
 *
 * Plain node, no dependencies.
 */
'use strict';

var fs = require('node:fs');
var path = require('node:path');

var RunLog = require('../shared/logRunEvent.js');
var ClassifyIntake = require('./classifyIntakeAndChooseLane.js');
var CollectEvidence = require('./collectEvidence.js');
var FreezeEvidence = require('./freezeEvidenceAndJudgeReadiness.js');
var DraftPackage = require('./draftCustomerIntentPackage.js');
var ValidateTemplate = require('./validatePackageAgainstTemplate.js');
var PreGate = require('./runRightProblemPreGate.js');
var ScoringPanel = require('./runScoringPanel.js');
var ChallengerReview = require('./runChallengerReview.js');
var ChallengerAnswers = require('./answerChallengerObjections.js');
var ChallengerRecheck = require('./runChallengerRecheck.js');
var RecheckAnswers = require('./answerChallengerRecheckObjections.js');
var HumanDecision = require('./parkForHumanDecision.js');
var ComputeVerdict = require('./computeGateVerdict.js');
var SpotCheck = require('./runTraceabilitySpotCheck.js');
var Confirmation = require('./parkForCustomerConfirmation.js');
var GateReport = require('./writeGateReport.js');

var AGENT_NAME = 'pm-agent';
var DEFAULT_MOCK_BASE_URL = 'http://127.0.0.1:4731';
var DEFAULT_STANDARD_VERSION = 'IntentGate Standard v1.3';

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

/* Stops the run for a mind call that has no valid answer yet.
 * An 'awaiting' outcome is the clean in-session park; 'invalid' and
 * 'failed' mean a filed answer failed shape validation (mind.js has
 * written the feedback file and counted the attempt). */
function stopForMindCall(runDir, outcomeObject, stageName) {
  var status = outcomeObject.outcome === 'awaiting' ? 'AWAITING_MIND' : 'MIND_CALL_' + String(outcomeObject.outcome).toUpperCase();
  RunLog.logRunEvent(runDir, {
    agent: AGENT_NAME, stage: 'runPmAgent', event: 'run-stopped',
    inputs: [stageName], outputs: [], outcome: status,
    detail: 'Run stopped at stage ' + stageName + ': a mind call has no valid answer filed (' + outcomeObject.outcome + '). File the answer and re-run the same command.'
  });
  return printRunSummary({ status: status, stoppedAtStage: stageName });
}

/* Writes the hand-off: exactly two files — the customer intent
 * package and the gate report — into <runDir>/handoff/. This is the
 * contract the builder agent receives (Decision Log P-001). */
function writeHandoff(runDir) {
  var handoffDir = path.join(runDir, 'handoff');
  fs.mkdirSync(handoffDir, { recursive: true });
  fs.copyFileSync(path.join(runDir, 'customer-intent-package.md'), path.join(handoffDir, 'customer-intent-package.md'));
  fs.copyFileSync(path.join(runDir, 'gate-report.md'), path.join(handoffDir, 'gate-report.md'));
  RunLog.logRunEvent(runDir, {
    agent: AGENT_NAME, stage: 'runPmAgent', event: 'handoff-written',
    inputs: ['customer-intent-package.md', 'gate-report.md'], outputs: [handoffDir],
    outcome: 'ok',
    detail: 'Hand-off written: exactly two files — the customer intent package and the gate report.'
  });
}

/* Writes the gate report for the lane that ran: the light report
 * for a fast-lane run (from the spot-check record, never the
 * full-gate records), the full report otherwise. */
function writeGateReportForLane(runDir, standardVersion, confirmationState, confirmationReason, isFastLane) {
  if (isFastLane) {
    return GateReport.runWriteLightGateReportStage({
      runDir: runDir,
      standardVersion: standardVersion,
      confirmationState: confirmationState,
      confirmationReason: confirmationReason
    });
  }
  return GateReport.runWriteGateReportStage({
    runDir: runDir,
    standardVersion: standardVersion,
    confirmationState: confirmationState,
    confirmationReason: confirmationReason
  });
}

/* Runs the whole PM agent over one run folder. Async because the
 * collection stage performs HTTP fetches. Returns the summary
 * object (also printed as the final line). */
async function runPmAgent(argv) {
  var useCaseDir = path.resolve(readArgument(argv, '--use-case'));
  var runDir = path.resolve(readArgument(argv, '--run-dir'));
  var mindMode = readArgument(argv, '--mind');
  var stubFixtureDir = readArgument(argv, '--stub-fixtures', null);
  var mockBaseUrl = readArgument(argv, '--mock-base-url', DEFAULT_MOCK_BASE_URL);
  var evidenceVersion = readArgument(argv, '--evidence-version', 'v1');
  var standardVersion = readArgument(argv, '--standard-version', DEFAULT_STANDARD_VERSION);
  var projectRoot = path.resolve(__dirname, '..', '..', '..');

  if (mindMode !== 'stub' && mindMode !== 'in-session') {
    throw new Error('--mind must be "stub" or "in-session", found: ' + mindMode);
  }
  if (mindMode === 'stub' && !stubFixtureDir) {
    throw new Error('--mind stub requires --stub-fixtures <folder>');
  }

  var useCase = JSON.parse(fs.readFileSync(path.join(useCaseDir, 'use-case.json'), 'utf8'));
  fs.mkdirSync(runDir, { recursive: true });
  var contextPath = path.join(runDir, 'run-context.json');
  if (!fs.existsSync(contextPath)) {
    fs.writeFileSync(contextPath, JSON.stringify({
      runId: path.basename(runDir),
      useCaseName: useCase.name,
      mindMode: mindMode
    }, null, 2) + '\n');
  }

  var context = {
    runDir: runDir,
    useCaseDir: useCaseDir,
    projectRoot: projectRoot,
    mindMode: mindMode,
    stubFixtureDir: stubFixtureDir ? path.resolve(stubFixtureDir) : null,
    mockBaseUrl: mockBaseUrl,
    evidenceVersion: evidenceVersion,
    standardVersion: standardVersion,
    seedFileNames: useCase.seedFiles,
    confirmingCustomerName: useCase.confirmingCustomerName
  };

  RunLog.logRunEvent(runDir, {
    agent: AGENT_NAME, stage: 'runPmAgent', event: 'run-started',
    inputs: [useCaseDir, 'mind mode: ' + mindMode], outputs: [runDir],
    outcome: 'ok',
    detail: 'PM agent run started for use case "' + useCase.name + '" (mind mode: ' + mindMode + ').'
  });

  /* Stage 1 — intake triage and lane. */
  /* Stage 1 — intake triage: classify the request, choose the lane. */
  var intake = ClassifyIntake.runClassifyIntakeAndChooseLaneStage(context);
  context.originatingRequestId = intake.intakeAnswers.originatingRequestId;
  context.lane = intake.lane;

  /* Stage 2 — the harvest. */
  /* Stage 2 — collect evidence (the harvest). */
  await CollectEvidence.runCollectEvidenceStage(context);

  /* Stage 3 — freeze + readiness. Insufficient evidence stops the
   * run: drafting refuses. */
  /* Stage 3 — freeze the evidence; the readiness verdict gates drafting. */
  var freeze = FreezeEvidence.runFreezeEvidenceAndJudgeReadinessStage(context);
  if (freeze.verdict !== 'sufficient') {
    RunLog.logRunEvent(runDir, {
      agent: AGENT_NAME, stage: 'runPmAgent', event: 'run-stopped',
      inputs: ['evidence-readiness.md'], outputs: [], outcome: 'evidence-insufficient',
      detail: 'Run stopped: the evidence-readiness verdict is "insufficient" — ' + freeze.problems.join('; ') + '. Drafting refuses on insufficient evidence.'
    });
    return printRunSummary({ status: 'EVIDENCE_INSUFFICIENT', problems: freeze.problems });
  }

  /* Stage 4 — drafting (mind call). */
  /* Stage 4 — draft the customer intent package (mind call). */
  var drafted = DraftPackage.runDraftCustomerIntentPackageStage(context);
  if (drafted.outcome !== 'drafted') return stopForMindCall(runDir, drafted, 'draftCustomerIntentPackage');

  /* Stage 5 — template validation. A failure is a drafting failure:
   * the package is returned unscored. */
  /* Stage 5 — validate the package against the template (mechanical). */
  var templateCheck = ValidateTemplate.runValidatePackageAgainstTemplateStage(context);
  if (templateCheck.outcome !== 'valid') {
    RunLog.logRunEvent(runDir, {
      agent: AGENT_NAME, stage: 'runPmAgent', event: 'run-stopped',
      inputs: ['template-validation.md'], outputs: [], outcome: 'drafting-failure',
      detail: 'Run stopped: the package failed template validation and is returned unscored — ' + templateCheck.validation.missingSections.join('; ')
    });
    return printRunSummary({ status: 'DRAFTING_FAILURE', missingSections: templateCheck.validation.missingSections });
  }

  /* The lane routes what happens after drafting (IntentGate
   * Standard v1.3, "The lane routes discovery"). On the fast lane,
   * stages 6–10 are skipped and the traceability spot-check runs
   * instead. A failed spot-check escalates the package to the full
   * gate — the failure path is a fuller check, not a closed door. */
  var lane = intake.lane;
  var isFastLane = (lane === 'fast-lane');
  var lightCheck = null;
  var verdict = null;

  if (isFastLane) {
    lightCheck = SpotCheck.runTraceabilitySpotCheckStage(context);
    if (lightCheck.outcome === 'fail') {
      RunLog.logRunEvent(runDir, {
        agent: AGENT_NAME, stage: 'runPmAgent', event: 'lane-escalated',
        inputs: ['traceability-spot-check.json'], outputs: [], outcome: 'escalated',
        detail: 'Fast-lane spot-check failed (' + (lightCheck.problems || []).join('; ') + ') — the package escalates to the full gate (Standard: a failed spot check escalates).'
      });
      isFastLane = false;
    }
  }

  if (!isFastLane) {
    /* Stage 6 — Right Problem pre-gate (issues the seat calls). */
    /* Stage 6 — the Right Problem pre-gate (the four sealed seat calls). */
    var pregate = PreGate.runRightProblemPreGateStage(context);
    if (pregate.outcome !== 'match' && pregate.outcome !== 'majority-mismatch') {
      return stopForMindCall(runDir, pregate, 'runRightProblemPreGate');
    }

    /* Stage 7 — scoring panel record. */
    /* Stage 7 — the scoring panel record. */
    var panel = ScoringPanel.runScoringPanelStage(context);
    if (panel.outcome !== 'scored') return stopForMindCall(runDir, panel, 'runScoringPanel');

    /* Stage 8 — Challenger. */
    /* Stage 8 — the Challenger review. */
    var challenger = ChallengerReview.runChallengerReviewStage(context);
    if (challenger.outcome !== 'filed') return stopForMindCall(runDir, challenger, 'runChallengerReview');

    /* Stage 9 — the drafting run answers the Challenger. */
    /* Stage 9 — the drafting run answers the Challenger. */
    var answers = ChallengerAnswers.runAnswerChallengerObjectionsStage(context);
    if (answers.outcome !== 'answered') return stopForMindCall(runDir, answers, 'answerChallengerObjections');

    /* Stage 9b — the Challenger re-check (P-021): one sealed
     * second pass, scoped to the changes the answers describe. */
    /* Stage 9b — the Challenger re-check (one sealed second pass). */
    var recheck = ChallengerRecheck.runChallengerRecheckStage(context);
    if (recheck.outcome !== 'filed') return stopForMindCall(runDir, recheck, 'runChallengerRecheck');

    /* Stage 9c — the drafting run answers the re-check's
     * objections, once (only when the re-check raised any). */
    /* Stage 9c — the drafting run answers the re-check, once. */
    var recheckAnswers = RecheckAnswers.runAnswerChallengerRecheckObjectionsStage(context);
    if (recheckAnswers.outcome !== 'answered' && recheckAnswers.outcome !== 'not-needed') {
      return stopForMindCall(runDir, recheckAnswers, 'answerChallengerRecheckObjections');
    }

    /* Stage 10 — the verdict, computed. */
    /* Stage 10 — the gate verdict (computed, mechanically). */
    verdict = ComputeVerdict.runComputeGateVerdictStage(context);

    if (verdict.verdict !== 'PASS') {
      GateReport.runWriteGateReportStage({
        runDir: runDir,
        standardVersion: standardVersion,
        confirmationState: 'not sought — the score verdict is ' + verdict.verdict,
        confirmationReason: null
      });
      RunLog.logRunEvent(runDir, {
        agent: AGENT_NAME, stage: 'runPmAgent', event: 'run-completed',
        inputs: ['gate-verdict.json'], outputs: ['gate-report.md'], outcome: verdict.verdict,
        detail: 'Run complete with verdict ' + verdict.verdict + '; no confirmation is sought and no hand-off is written.'
      });
      return printRunSummary({ status: 'COMPLETE', verdict: verdict.verdict, reasons: verdict.reasons });
    }

    /* Stage 10b — a human decision when the re-check found
     * anything (P-021): the re-check's objections were answered
     * once, and no third Challenger call is issued, so a human
     * decides whether the fix holds (proceed) or the revision is
     * not trustworthy (return to discovery). */
    /* Stage 10b — human decision after the re-check (only when it found anything). */
    if (recheck.verdict === 'objections') {
      var humanDecision = HumanDecision.runParkForHumanDecisionStage(context);
      if (humanDecision.state === 'parked') {
        writeGateReportForLane(runDir, standardVersion, 'awaiting a human decision on the re-check (parked)', null, isFastLane);
        return printRunSummary({ status: 'PARKED_FOR_HUMAN_DECISION', verdict: 'PASS', recheck: 'objections' });
      }
      if (humanDecision.state === 'return-to-discovery') {
        writeGateReportForLane(runDir, standardVersion, 'not sought — the human decision returned the package to discovery after the re-check', humanDecision.reason, isFastLane);
        RunLog.logRunEvent(runDir, {
          agent: AGENT_NAME, stage: 'runPmAgent', event: 'run-completed',
          inputs: ['human-decision-record.json'], outputs: ['gate-report.md'], outcome: 'RETURN TO DISCOVERY',
          detail: 'Run complete: the re-check found ' + recheck.objections.length + ' objection(s) in the changes, and the human decision returned the package to discovery (' + humanDecision.reason + '); no confirmation is sought and no hand-off is written.'
        });
        return printRunSummary({ status: 'COMPLETE', verdict: 'RETURN TO DISCOVERY', reasons: ['The Challenger re-check found ' + recheck.objections.length + ' objection(s) in the changes the answers describe; the human decision returned the package to discovery.'] });
      }
    }
  }

  /* Stage 11 — customer confirmation. The run parks here until an
   * explicit decision is filed. */
  /* Stage 11 — customer confirmation: the run parks until explicitly confirmed. */
  var confirmation = Confirmation.runParkForCustomerConfirmationStage(context);
  if (confirmation.state === 'parked') {
    writeGateReportForLane(runDir, standardVersion, 'awaiting the customer\'s explicit decision (parked)', null, isFastLane);
    if (isFastLane) {
      return printRunSummary({ status: 'PARKED_AT_CONFIRMATION', verdict: 'PASS', lane: 'fast-lane', lightCheck: 'pass' });
    }
    return printRunSummary({ status: 'PARKED_AT_CONFIRMATION', verdict: 'PASS' });
  }
  if (confirmation.state === 'declined') {
    writeGateReportForLane(runDir, standardVersion, 'declined', confirmation.reason, isFastLane);
    RunLog.logRunEvent(runDir, {
      agent: AGENT_NAME, stage: 'runPmAgent', event: 'run-completed',
      inputs: ['confirmation-record.json'], outputs: ['gate-report.md'], outcome: 'declined',
      detail: 'Run complete: the customer declined the package (' + confirmation.reason + '); no hand-off is written.'
    });
    if (isFastLane) {
      return printRunSummary({ status: 'DECLINED', verdict: 'PASS', lane: 'fast-lane', reason: confirmation.reason });
    }
    return printRunSummary({ status: 'DECLINED', verdict: 'PASS', reason: confirmation.reason });
  }

  /* Stage 12 — final gate report, then the hand-off. */
  writeGateReportForLane(runDir, standardVersion, 'confirmed', null, isFastLane);
  writeHandoff(runDir);
  RunLog.logRunEvent(runDir, {
    agent: AGENT_NAME, stage: 'runPmAgent', event: 'run-completed',
    inputs: ['confirmation-record.json'], outputs: ['handoff/'], outcome: 'PASS',
    detail: 'Run complete: verdict PASS, customer confirmed, hand-off written (package + gate report).'
  });
  if (isFastLane) {
    return printRunSummary({ status: 'COMPLETE', verdict: 'PASS', lane: 'fast-lane', handoffDir: path.join(runDir, 'handoff') });
  }
  return printRunSummary({ status: 'COMPLETE', verdict: 'PASS', handoffDir: path.join(runDir, 'handoff') });
}

if (require.main === module) {
  runPmAgent(process.argv.slice(2)).catch(function (err) {
    console.error('runPmAgent failed: ' + err.message);
    process.exit(1);
  });
}

module.exports = { runPmAgent: runPmAgent };
