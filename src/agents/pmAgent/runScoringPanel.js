/*
 * runScoringPanel.js — Act 1, stage 7: the scoring panel record.
 *
 * The seats' mind calls were issued (and answered) by the pre-gate
 * stage — pre-gate is step 1 of every seat's call, scoring is step
 * 2 of the same call. This stage reads the four filed answers and
 * assembles the panel record: each seat's scores per dimension, the
 * per-dimension medians, the total, and every seat's spread flagged
 * where the seats disagree by 3 or more on a dimension (IntentGate
 * Standard v1.2, "The panel").
 *
 * Judgment stays with the seats; this stage only collects and
 * computes. The verdict itself is computed by computeGateVerdict.js.
 *
 * Plain node, no dependencies.
 */
'use strict';

var fs = require('node:fs');
var path = require('node:path');

var RunLog = require('../shared/logRunEvent.js');
var Mind = require('../shared/mind.js');
var PanelSeats = require('./panelSeats.js');

var STAGE_NAME = 'runScoringPanel';
var AGENT_NAME = 'pm-agent';

/* The four scored dimensions, in the standard's order. */
var DIMENSION_NAMES = [
  'Problem clarity',
  'Accuracy & traceability',
  'Prioritization logic',
  'Measurable success'
];

/* The median of a list of numbers: the middle value, or the mean of
 * the two middle values for an even count (the standard's panel has
 * four seats, so medians land on whole or half points). */
function medianOfNumbers(numbers) {
  var sorted = numbers.slice().sort(function (a, b) { return a - b; });
  var middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[middle];
  return (sorted[middle - 1] + sorted[middle]) / 2;
}

/* Runs the scoring-panel stage: reads the four seat answers and
 * writes <runDir>/panel-record.json.
 *   context.runDir
 * Returns { outcome: 'scored', panelRecord } or
 * { outcome: 'awaiting', missingSeatCallId } when a seat answer is
 * not filed. Skips (idempotently) when the record already exists. */
function runScoringPanelStage(context) {
  var recordPath = path.join(context.runDir, 'panel-record.json');
  if (fs.existsSync(recordPath)) {
    var existing = JSON.parse(fs.readFileSync(recordPath, 'utf8'));
    RunLog.logRunEvent(context.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-skipped',
      inputs: [recordPath], outputs: ['total ' + existing.total], outcome: 'skipped',
      detail: 'Panel record already filed: medians total ' + existing.total + ' of 20.'
    });
    return { outcome: 'scored', panelRecord: existing };
  }

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-started',
    inputs: PanelSeats.SEAT_DEFINITIONS.map(function (seatDefinition) { return 'mind-calls/' + seatDefinition.callId + '.response.md'; }),
    outputs: [], outcome: 'ok', detail: 'Assembling the panel record from the four sealed seat answers.'
  });

  var seats = [];
  for (var i = 0; i < PanelSeats.SEAT_DEFINITIONS.length; i++) {
    var seatDefinition = PanelSeats.SEAT_DEFINITIONS[i];
    var read = Mind.readResponse(context.runDir, seatDefinition.callId);
    if (read.status !== 'ok') {
      RunLog.logRunEvent(context.runDir, {
        agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-blocked',
        inputs: ['mind-calls/' + seatDefinition.callId + '.response.md'], outputs: [],
        outcome: read.status,
        detail: 'Seat "' + seatDefinition.seatName + '" has no valid filed answer (' + read.status + '); the panel record cannot be assembled.'
      });
      return { outcome: read.status === 'awaiting' ? 'awaiting' : read.status, missingSeatCallId: seatDefinition.callId };
    }
    seats.push({
      callId: seatDefinition.callId,
      seatName: seatDefinition.seatName,
      scores: read.fields.scores,
      reasons: read.fields.reasons,
      citations: read.fields.citations
    });
  }

  var medians = {};
  var flaggedSpreads = [];
  DIMENSION_NAMES.forEach(function (dimensionName) {
    var values = seats.map(function (seat) { return seat.scores[dimensionName]; });
    medians[dimensionName] = medianOfNumbers(values);
    var spread = Math.max.apply(null, values) - Math.min.apply(null, values);
    if (spread >= 3) {
      flaggedSpreads.push({
        dimension: dimensionName,
        spread: spread,
        note: 'The seats disagree by ' + spread + ' points on ' + dimensionName + '; the standard records a wide spread as a fact for the humans, never a verdict input.'
      });
    }
  });

  var total = DIMENSION_NAMES.reduce(function (sum, dimensionName) { return sum + medians[dimensionName]; }, 0);
  var panelRecord = {
    seats: seats,
    medians: medians,
    total: total,
    flaggedSpreads: flaggedSpreads
  };
  fs.writeFileSync(recordPath, JSON.stringify(panelRecord, null, 2) + '\n');

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-completed',
    inputs: PanelSeats.SEAT_DEFINITIONS.map(function (seatDefinition) { return 'mind-calls/' + seatDefinition.callId + '.response.md'; }),
    outputs: [recordPath], outcome: 'scored',
    detail: 'Panel record assembled: medians ' + DIMENSION_NAMES.map(function (dimensionName) { return dimensionName + ' ' + medians[dimensionName]; }).join(', ') + '; total ' + total + ' of 20; ' + flaggedSpreads.length + ' spread flag(s).'
  });
  return { outcome: 'scored', panelRecord: panelRecord };
}

module.exports = {
  DIMENSION_NAMES: DIMENSION_NAMES,
  medianOfNumbers: medianOfNumbers,
  runScoringPanelStage: runScoringPanelStage
};
