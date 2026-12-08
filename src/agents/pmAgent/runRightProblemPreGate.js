/*
 * runRightProblemPreGate.js — Act 1, stage 6: the Right Problem
 * pre-gate (IntentGate Standard v1.2, Step 0b).
 *
 * Before any scoring, each seat independently names the top problem
 * it sees in the evidence, and the panel's picks are compared with
 * the problem the package declares. The seats' work happens in this
 * stage because the pre-gate is step 1 of every seat's call: this
 * stage issues the four sealed seat calls (shared panel skeleton +
 * the seat's own lens + frozen evidence + package — nothing else),
 * and the scoring stage that follows reads the answers this stage
 * filed. No seat ever sees another seat's answer.
 *
 * How sameness is judged (fixed Nov 11, 2026, after run-002):
 * the judgment belongs to the seats, not the machinery. Each seat
 * call states its own top problem in the three slots the standard
 * names (sufferer, moment, cause), reads the package's declared
 * problem back in the same three slots, and answers one question —
 * is the package solving the panel's problem? — as a boolean
 * ("pregate_matches_declared") with a one-line reason naming the
 * slots that agree or differ. Sameness is judged slot by slot,
 * never by wording: two statements that agree on sufferer, moment,
 * and cause are the same problem however differently they are
 * phrased. The machinery keeps only the tally: a seat whose verdict
 * is false is a mismatch for that seat; a majority of seats
 * mismatching is a majority mismatch, and the gate returns the
 * package TO DISCOVERY unscored. Anything less is recorded and
 * scoring proceeds (the standard's "partly" — right problem, extra
 * scope — is judged under Prioritization logic, not here).
 *
 * What this replaced: the machinery used to normalize both
 * one-line statements (case, punctuation, whitespace) and compare
 * them as strings. Run-002 exposed that as a defect — all four
 * seats named the same problem in different words from the
 * package, the strings differed 4/4, and the gate returned the
 * package although every seat agreed in prose it was the right
 * problem. The string comparison is deleted, not kept as a
 * fallback: the machinery cannot judge meaning, so it must not
 * try. Mind judges, machinery counts — the same split the
 * verdict already uses.
 *
 * Plain node, no dependencies.
 */
'use strict';

var fs = require('node:fs');
var path = require('node:path');

var RunLog = require('../shared/logRunEvent.js');
var MindCall = require('../shared/issueMindCallAndReadAnswer.js');
var Mind = require('../shared/mind.js');
var Freeze = require('./freezeEvidenceAndJudgeReadiness.js');
var PanelSeats = require('./panelSeats.js');

var STAGE_NAME = 'runRightProblemPreGate';
var AGENT_NAME = 'pm-agent';

/* Assembles one seat's sealed prompt: the shared panel skeleton,
 * the seat's own lens, the frozen evidence, the package, and the
 * answer-shape footer for the seat-scores schema. Returns the
 * prompt text. */
function assembleSeatPrompt(projectRoot, seatDefinition, frozenEvidenceText, packageText) {
  var sharedSkeleton = fs.readFileSync(path.join(projectRoot, 'prompts', 'panel-shared.md'), 'utf8');
  var seatLens = fs.readFileSync(path.join(projectRoot, 'prompts', seatDefinition.promptFileName), 'utf8');
  var parts = [
    sharedSkeleton.trim(),
    '',
    '---',
    '## Your seat: ' + seatDefinition.seatName,
    '',
    seatLens.trim(),
    '',
    '---',
    '## The frozen customer evidence',
    '',
    frozenEvidenceText,
    '',
    '---',
    '## The customer intent package under judgment',
    '',
    packageText.trim(),
    MindCall.mindCallFormatInstructions('seat-scores', [
      '- "pregate_top": your top problem in ONE line, stated by sufferer, painful moment, and underlying cause',
      '- "pregate_runner_up": the runner-up problem you rejected, in one line',
      '- "pregate_top_slots": your top problem in the three slots — "sufferer" (who hurts), "moment" (the painful moment), "cause" (the underlying cause)',
      '- "pregate_package_slots": the problem the package declares, read back in the same three slots',
      '- "pregate_matches_declared": true when the package\'s problem and your top problem agree on sufferer, moment, and cause — judged slot by slot, never by wording; two statements that agree on all three slots are the same problem however differently they are phrased',
      '- "pregate_match_reason": one line naming the slots that agree or, when they do not, the slot they differ on',
      '- "scores": an object with one integer score 1..5 for each of: "Problem clarity", "Accuracy & traceability", "Prioritization logic", "Measurable success"',
      '- "reasons": an object with a one-line justification for each of the four dimensions, naming what you checked (any Accuracy deduction must cite the evidence)',
      '- "citations": an array of the standard\'s rules and evidence items your judgment rests on'
    ])
  ];
  return parts.join('\n');
}

/* Reads the drafting call's declared problem line from its filed
 * answer. Returns the string, or null when unavailable. */
function readDeclaredProblem(runDir) {
  var read = Mind.readResponse(runDir, 'drafting');
  if (read.status === 'ok' && read.fields && typeof read.fields.declared_problem === 'string') {
    return read.fields.declared_problem;
  }
  return null;
}

/* Runs the pre-gate stage: issues the four sealed seat calls, then
 * tallies each seat's own slot-by-slot match verdict. The tally is
 * the machinery's only judgment here; the seats judged sameness.
 *   context.runDir, context.projectRoot, context.mindMode,
 *   context.stubFixtureDir
 * Returns { outcome: 'match' | 'majority-mismatch', mismatchedSeatCount,
 * seatCount, perSeat } or a mind-call outcome object when a seat
 * call has no valid answer yet. */
function runRightProblemPreGateStage(context) {
  var recordPath = path.join(context.runDir, 'pregate-record.json');
  if (fs.existsSync(recordPath)) {
    var existing = JSON.parse(fs.readFileSync(recordPath, 'utf8'));
    RunLog.logRunEvent(context.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-skipped',
      inputs: [recordPath], outputs: [existing.outcome], outcome: 'skipped',
      detail: 'Pre-gate record already filed: ' + existing.outcome + ' (' + existing.mismatchedSeatCount + ' of ' + existing.seatCount + ' seats mismatched).'
    });
    return existing;
  }

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-started',
    inputs: ['prompts/panel-shared.md', 'frozen-evidence/', 'customer-intent-package.md'], outputs: [],
    outcome: 'ok', detail: 'Issuing the four sealed seat calls and comparing top problems (the Right Problem pre-gate).'
  });

  var frozenEvidenceText = Freeze.readFrozenEvidenceText(context.runDir);
  var packageText = fs.readFileSync(path.join(context.runDir, 'customer-intent-package.md'), 'utf8');

  for (var i = 0; i < PanelSeats.SEAT_DEFINITIONS.length; i++) {
    var seat = PanelSeats.SEAT_DEFINITIONS[i];
    var promptText = assembleSeatPrompt(context.projectRoot, seat, frozenEvidenceText, packageText);
    var answer = MindCall.issueMindCallAndReadAnswer({
      runDir: context.runDir,
      callId: seat.callId,
      promptText: promptText,
      schemaName: 'seat-scores',
      mindMode: context.mindMode,
      stubFixtureDir: context.stubFixtureDir,
      agent: AGENT_NAME,
      stage: STAGE_NAME
    });
    if (answer.outcome !== 'answered') return answer;
  }

  var declaredProblem = readDeclaredProblem(context.runDir);
  var perSeat = [];
  var mismatchedSeatCount = 0;
  PanelSeats.SEAT_DEFINITIONS.forEach(function (seatDefinition) {
    var read = Mind.readResponse(context.runDir, seatDefinition.callId);
    var matches = read.fields.pregate_matches_declared === true;
    if (!matches) mismatchedSeatCount += 1;
    perSeat.push({
      callId: seatDefinition.callId,
      seatName: seatDefinition.seatName,
      pregateTop: read.fields.pregate_top,
      pregateRunnerUp: read.fields.pregate_runner_up,
      pregateTopSlots: read.fields.pregate_top_slots,
      pregatePackageSlots: read.fields.pregate_package_slots,
      pregateMatchReason: read.fields.pregate_match_reason,
      matchesDeclaredProblem: matches
    });
  });

  var seatCount = PanelSeats.SEAT_DEFINITIONS.length;
  var majorityMismatch = mismatchedSeatCount * 2 > seatCount;
  var record = {
    outcome: majorityMismatch ? 'majority-mismatch' : 'match',
    declaredProblem: declaredProblem,
    mismatchedSeatCount: mismatchedSeatCount,
    seatCount: seatCount,
    perSeat: perSeat
  };
  fs.writeFileSync(recordPath, JSON.stringify(record, null, 2) + '\n');

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-completed',
    inputs: PanelSeats.SEAT_DEFINITIONS.map(function (seatDefinition) { return 'mind-calls/' + seatDefinition.callId + '.response.md'; }),
    outputs: [recordPath], outcome: record.outcome,
    detail: 'Pre-gate: ' + (majorityMismatch
      ? 'majority mismatch — ' + mismatchedSeatCount + ' of ' + seatCount + ' seats named a different top problem than the package; the gate returns the package to discovery.'
      : 'match — ' + (seatCount - mismatchedSeatCount) + ' of ' + seatCount + ' seats named the package\'s problem; scoring proceeds.')
  });
  return record;
}

module.exports = {
  assembleSeatPrompt: assembleSeatPrompt,
  runRightProblemPreGateStage: runRightProblemPreGateStage
};
