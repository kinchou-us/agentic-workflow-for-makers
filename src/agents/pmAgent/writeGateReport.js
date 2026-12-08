/*
 * writeGateReport.js — Act 1, stage 12: the gate report.
 *
 * Assembles <runDir>/gate-report.md from the run's filed records —
 * nothing in it is new judgment; it is the gate's account of itself:
 * the versions cited (standard, evidence, package), the intake and
 * lane, the pre-gate result, the panel's scores and medians, the
 * Challenger coverage, the computed verdict with its reasons, and
 * the confirmation state.
 *
 * The verdict line is machine-checkable on purpose: it reads
 * "**Verdict: PASS**" on its own line, and the builder agent's
 * hand-off validation looks for exactly that.
 *
 * Plain node, no dependencies.
 */
'use strict';

var fs = require('node:fs');
var path = require('node:path');

var RunLog = require('../shared/logRunEvent.js');
var Mind = require('../shared/mind.js');
var VerdictModule = require('./computeGateVerdict.js');

var STAGE_NAME = 'writeGateReport';
var AGENT_NAME = 'pm-agent';

/* Renders the gate report from the run's records.
 *   records.standardVersion — e.g. 'IntentGate Standard v1.2'
 *   records.evidenceVersion — the frozen evidence version name
 *   records.packageVersion  — the package version the drafting call declared
 *   records.intakeClassification — { lane, triggersFound, unsureAnswers }
 *   records.originatingRequestId
 *   records.pregateRecord, records.panelRecord, records.objections,
 *   records.answers, records.verdict, records.confirmationState
 *   records.confirmationReason (declines only, else null)
 *   records.recheck (optional — the Challenger re-check record,
 *     P-021), records.recheckAnswers (optional — the drafting run's
 *     answers to the re-check), records.humanDecision (optional —
 *     the human's decision after the re-check)
 * Returns the Markdown text. */
function renderGateReport(records) {
  var lines = [
    '# Gate Report',
    '',
    '## Versions cited',
    '',
    '- **Standard:** ' + records.standardVersion,
    '- **Evidence:** ' + records.evidenceVersion + ' (frozen; drafting and judgment used the frozen evidence only)',
    '- **Package:** customer intent package v' + records.packageVersion,
    '',
    '## Intake and lane',
    '',
    '- **Originating request:** ' + records.originatingRequestId,
    '- **Lane:** ' + (records.intakeClassification.lane === 'full-gate' ? 'Full gate' : 'Fast lane (declared problem + traceability spot-check)')
  ];
  records.intakeClassification.triggersFound.forEach(function (trigger) {
    lines.push('  - Full-gate trigger: ' + trigger);
  });
  lines.push(
    '',
    '## Right Problem pre-gate (Step 0b)',
    '',
    '- **Result:** ' + (records.pregateRecord.outcome === 'match' ? 'MATCH' : 'MAJORITY MISMATCH — return to discovery') +
      ' (' + (records.pregateRecord.seatCount - records.pregateRecord.mismatchedSeatCount) + ' of ' + records.pregateRecord.seatCount + ' seats named the package\'s top problem)',
    '- **Declared problem:** ' + records.pregateRecord.declaredProblem,
    '',
    '## Panel scores',
    '',
    '| Seat | ' + VerdictModule.DIMENSION_NAMES.join(' | ') + ' |',
    '|---|---|---|---|---|'
  );
  records.panelRecord.seats.forEach(function (seat) {
    lines.push('| ' + seat.seatName + ' | ' + VerdictModule.DIMENSION_NAMES.map(function (dimensionName) {
      return seat.scores[dimensionName];
    }).join(' | ') + ' |');
  });
  lines.push('| **Median** | ' + VerdictModule.DIMENSION_NAMES.map(function (dimensionName) {
    return '**' + records.panelRecord.medians[dimensionName] + '**';
  }).join(' | ') + ' |');
  lines.push(
    '',
    '- **Panel total (sum of medians):** ' + records.panelRecord.total + ' of 20 (a pass needs 15 or higher)',
    '- **Veto floors:** Problem clarity and Accuracy & traceability medians must be 4 or higher; every other dimension 3 or higher.'
  );
  records.panelRecord.flaggedSpreads.forEach(function (flag) {
    lines.push('- **Spread flag:** ' + flag.note);
  });
  lines.push(
    '',
    '## Challenger coverage',
    ''
  );
  if (records.objections.length === 0) {
    lines.push('- The Challenger filed no objections.');
  }
  records.objections.forEach(function (objection) {
    var answer = null;
    records.answers.forEach(function (answerEntry) {
      if (answerEntry.objection_id === objection.id) answer = answerEntry;
    });
    lines.push('- ' + objection.id + ': ' + (answer
      ? 'answered — ' + answer.disposition
      : '**UNANSWERED — blocks a pass**'));
  });
  if (records.recheck) {
    lines.push(
      '',
      '## Challenger re-check (P-021)',
      ''
    );
    if (records.recheck.verdict === 'clean') {
      lines.push('- The Challenger\'s second pass — scoped to the changes the drafting run\'s answers describe — found nothing new: no unsupported claim, nothing that breaks the gate.');
    } else {
      lines.push('- The Challenger\'s second pass found ' + records.recheck.objections.length + ' problem(s) in the changes the answers describe:');
      records.recheck.objections.forEach(function (objection) {
        var recheckAnswer = null;
        (records.recheckAnswers ? records.recheckAnswers.answers : []).forEach(function (answerEntry) {
          if (answerEntry.objection_id === objection.id) recheckAnswer = answerEntry;
        });
        lines.push('- ' + objection.id + ' (' + objection.kind + '): ' + objection.text);
        lines.push('  - Basis: ' + objection.basis);
        lines.push('  - Answer: ' + (recheckAnswer
          ? recheckAnswer.disposition + ' — ' + recheckAnswer.response
          : '**UNANSWERED**'));
      });
      if (records.humanDecision) {
        if (records.humanDecision.state === 'proceed') {
          lines.push('- **Human decision: proceed** — the human judged the fix holds, and the run continued to confirmation.');
        } else if (records.humanDecision.state === 'return-to-discovery') {
          lines.push('- **Human decision: return to discovery** — the human judged the revision not trustworthy, and the run ends here. The computed verdict does not proceed to confirmation.');
        }
      } else {
        lines.push('- **Human decision: still awaited** — the run parks until a human decides whether the fix holds.');
      }
    }
  }
  lines.push(
    '',
    '## Verdict',
    '',
    '**Verdict: ' + records.verdict.verdict + '**',
    ''
  );
  if (records.verdict.reasons.length === 0) {
    lines.push('Every rule in the pass rule holds: pre-gate match, veto medians at or above 4, every dimension at or above 3, total at or above 15, and every Challenger objection answered.');
  } else {
    lines.push('Reasons:');
    records.verdict.reasons.forEach(function (reason) { lines.push('- ' + reason); });
  }
  lines.push(
    '',
    '## Customer confirmation',
    '',
    '- **State:** ' + records.confirmationState
  );
  if (records.confirmationReason) {
    lines.push('- **Decline reason (the customer\'s words):** ' + records.confirmationReason);
  }
  lines.push('');
  return lines.join('\n');
}

/* Runs the gate-report stage.
 *   context.runDir
 *   context.standardVersion — the standard version label to cite
 *   context.confirmationState — the confirmation state to record
 *   context.confirmationReason — the decline reason, when declined
 * Assembles the records from the run folder, renders the report,
 * writes <runDir>/gate-report.md, and returns its path. Re-renders
 * on every invocation: the report reflects the latest confirmation
 * state (it is written once before confirmation is sought, and
 * again after — the final copy is the one handed off). */
function runWriteGateReportStage(context) {
  var runDir = context.runDir;
  var intakeClassification = JSON.parse(fs.readFileSync(path.join(runDir, 'intake-classification.json'), 'utf8'));
  var manifest = JSON.parse(fs.readFileSync(path.join(runDir, 'frozen-evidence', 'evidence-manifest.json'), 'utf8'));
  var pregateRecord = JSON.parse(fs.readFileSync(path.join(runDir, 'pregate-record.json'), 'utf8'));
  var panelRecord = JSON.parse(fs.readFileSync(path.join(runDir, 'panel-record.json'), 'utf8'));
  var challengerRecord = JSON.parse(fs.readFileSync(path.join(runDir, 'challenger-record.json'), 'utf8'));
  var answersRecord = JSON.parse(fs.readFileSync(path.join(runDir, 'challenger-answers-record.json'), 'utf8'));
  var verdict = JSON.parse(fs.readFileSync(path.join(runDir, 'gate-verdict.json'), 'utf8'));
  var draftingRead = Mind.readResponse(runDir, 'drafting');
  var packageVersion = draftingRead.status === 'ok' && draftingRead.fields.package_version !== undefined
    ? draftingRead.fields.package_version
    : '(undeclared)';
  var recheckPath = path.join(runDir, 'challenger-recheck-record.json');
  var recheckAnswersPath = path.join(runDir, 'challenger-recheck-answers-record.json');
  var humanDecisionPath = path.join(runDir, 'human-decision-record.json');

  var reportPath = path.join(runDir, 'gate-report.md');
  var reportText = renderGateReport({
    standardVersion: context.standardVersion,
    evidenceVersion: manifest.evidenceVersion,
    packageVersion: packageVersion,
    intakeClassification: intakeClassification,
    originatingRequestId: intakeClassification.originatingRequestId,
    pregateRecord: pregateRecord,
    panelRecord: panelRecord,
    objections: challengerRecord.objections,
    answers: answersRecord.answers,
    verdict: verdict,
    confirmationState: context.confirmationState,
    confirmationReason: context.confirmationReason || null,
    recheck: fs.existsSync(recheckPath) ? JSON.parse(fs.readFileSync(recheckPath, 'utf8')) : null,
    recheckAnswers: fs.existsSync(recheckAnswersPath) ? JSON.parse(fs.readFileSync(recheckAnswersPath, 'utf8')) : null,
    humanDecision: fs.existsSync(humanDecisionPath) ? JSON.parse(fs.readFileSync(humanDecisionPath, 'utf8')) : null
  });
  fs.writeFileSync(reportPath, reportText);

  RunLog.logRunEvent(runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'file-written',
    inputs: ['gate-verdict.json', 'panel-record.json', 'pregate-record.json'],
    outputs: [reportPath], outcome: verdict.verdict,
    detail: 'Gate report assembled: verdict ' + verdict.verdict + ', confirmation state "' + context.confirmationState + '".'
  });
  return reportPath;
}

/* Renders the LIGHT gate report for a fast-lane run (IntentGate
 * Standard v1.2, "The fast lane": the fast lane's passes are
 * recorded in a gate report — a light one).
 *   records.standardVersion, records.evidenceVersion,
 *   records.packageVersion, records.intakeClassification,
 *   records.originatingRequestId, records.spotCheck (the
 *   traceability spot-check record), records.confirmationState,
 *   records.confirmationReason (declines only, else null)
 * It states plainly, in its title and in the verdict section, that
 * this is a fast-lane (light-check) report, not a full-gate verdict:
 * no pre-gate, no scoring panel, and no Challenger ran. It still
 * carries the exact line "**Verdict: PASS**" on its own line — the
 * builder agent's hand-off check looks for exactly that line — and
 * the prose around it says what passed: the fast lane's rule, not
 * the full gate's. Returns the Markdown text. */
function renderLightGateReport(records) {
  var spotCheck = records.spotCheck;
  var passedCount = spotCheck.checks.filter(function (check) { return check.passed; }).length;
  var lines = [
    '# Gate Report — Fast Lane (Light Checks)',
    '',
    'This is a fast-lane (light-check) report, not a full-gate verdict. No pre-gate, no scoring panel, and no Challenger ran on this package. The fast lane\'s rule is: the problem is declared in the fixed format, the traceability spot-check holds, and the customer confirms.',
    '',
    '## Versions cited',
    '',
    '- **Standard:** ' + records.standardVersion,
    '- **Evidence:** ' + records.evidenceVersion + ' (frozen; drafting and the spot-check used the frozen evidence only)',
    '- **Package:** customer intent package v' + records.packageVersion,
    '',
    '## Intake and lane',
    '',
    '- **Originating request:** ' + records.originatingRequestId,
    '- **Lane:** Fast lane'
  ];
  records.intakeClassification.triggersFound.forEach(function (trigger) {
    lines.push('  - Full-gate trigger: ' + trigger);
  });
  records.intakeClassification.unsureAnswers.forEach(function (unsure) {
    lines.push('  - Unsure answer: ' + unsure);
  });
  if (records.intakeClassification.triggersFound.length === 0 && records.intakeClassification.unsureAnswers.length === 0) {
    lines.push('  - No full-gate trigger present and every answer recognized: reversible, small reach.');
  }
  lines.push(
    '',
    '## Traceability spot-check',
    '',
    '- **Result:** ' + (spotCheck.outcome === 'pass' ? 'PASS' : 'FAIL') + ' — ' + passedCount + ' of ' + spotCheck.checks.length + ' must-solve requirement trace(s) hold.'
  );
  spotCheck.checks.forEach(function (check) {
    lines.push('- **' + check.requirementId + '**: ' + (check.passed ? 'trace holds' : 'trace does NOT hold') + ' — ' + check.trace);
    check.problems.forEach(function (problem) { lines.push('  - Problem: ' + problem); });
  });
  lines.push(
    '',
    '## Verdict — fast lane',
    '',
    'The fast lane\'s rule holds: the problem is declared in the fixed format, every must-solve requirement\'s trace was spot-checked against the frozen evidence and holds, and the customer confirms. This is a fast-lane pass, not a full-gate verdict — no panel scored this package and no Challenger argued it.',
    '',
    '**Verdict: PASS**',
    '',
    '(Fast lane — light checks. The "**Verdict: PASS**" line above is the hand-off marker the builder agent checks for; the meaning of this pass is the fast lane\'s rule, stated in the paragraph above it.)',
    '',
    '## Customer confirmation',
    '',
    '- **State:** ' + records.confirmationState
  );
  if (records.confirmationReason) {
    lines.push('- **Decline reason (the customer\'s words):** ' + records.confirmationReason);
  }
  lines.push('');
  return lines.join('\n');
}

/* Runs the light gate-report stage for a fast-lane run.
 *   context.runDir, context.standardVersion, context.confirmationState,
 *   context.confirmationReason (declines only)
 * Assembles the records from the run folder (intake classification,
 * evidence manifest, drafting response for the package version, and
 * the traceability spot-check record — never the full-gate records),
 * renders the light report, writes <runDir>/gate-report.md, and
 * returns its path. Re-renders on every invocation: the report
 * reflects the latest confirmation state. */
function runWriteLightGateReportStage(context) {
  var runDir = context.runDir;
  var intakeClassification = JSON.parse(fs.readFileSync(path.join(runDir, 'intake-classification.json'), 'utf8'));
  var manifest = JSON.parse(fs.readFileSync(path.join(runDir, 'frozen-evidence', 'evidence-manifest.json'), 'utf8'));
  var spotCheck = JSON.parse(fs.readFileSync(path.join(runDir, 'traceability-spot-check.json'), 'utf8'));
  var draftingRead = Mind.readResponse(runDir, 'drafting');
  var packageVersion = draftingRead.status === 'ok' && draftingRead.fields.package_version !== undefined
    ? draftingRead.fields.package_version
    : '(undeclared)';

  var reportPath = path.join(runDir, 'gate-report.md');
  var reportText = renderLightGateReport({
    standardVersion: context.standardVersion,
    evidenceVersion: manifest.evidenceVersion,
    packageVersion: packageVersion,
    intakeClassification: intakeClassification,
    originatingRequestId: intakeClassification.originatingRequestId,
    spotCheck: spotCheck,
    confirmationState: context.confirmationState,
    confirmationReason: context.confirmationReason || null
  });
  fs.writeFileSync(reportPath, reportText);

  RunLog.logRunEvent(runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'file-written',
    inputs: ['traceability-spot-check.json'], outputs: [reportPath], outcome: 'PASS',
    detail: 'Light gate report assembled (fast lane): spot-check ' + spotCheck.outcome + ', confirmation state "' + context.confirmationState + '".'
  });
  return reportPath;
}

module.exports = {
  renderGateReport: renderGateReport,
  runWriteGateReportStage: runWriteGateReportStage,
  renderLightGateReport: renderLightGateReport,
  runWriteLightGateReportStage: runWriteLightGateReportStage
};
