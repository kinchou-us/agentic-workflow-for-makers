/*
 * computeGateVerdict.js — Act 1, stage 10: the verdict, computed.
 *
 * Pure machinery implementing IntentGate Standard v1.2, "Scoring
 * and the pass rule" — the standard's own words: "The rule is
 * mechanical. The panel scores; the gate computes. No one — person
 * or model — may average the vetoes away or override the floors."
 *
 * Inputs (all previously filed records):
 *   panelRecord      — per-seat scores + medians + total
 *   pregateRecord    — the pre-gate outcome (Step 0b)
 *   objections       — the Challenger's objections (ids)
 *   answeredObjectionIds — the objection ids the drafting run answered
 *
 * Rules, in the order the standard states them:
 *   1. A majority pre-gate mismatch ends the run: RETURN TO
 *      DISCOVERY, unscored by verdict (the panel's scores stand in
 *      the record as facts, but no pass is possible).
 *   2. Veto floors: the medians for Problem clarity and for
 *      Accuracy & traceability must be 4 or higher.
 *   3. Every dimension's median must be 3 or higher.
 *   4. The total of the four medians must be 15 or higher (of 20).
 *   5. Every Challenger objection must have an answer on file.
 * Any of rules 2–5 failing yields REVISE, with a reasons list naming
 * EVERY failed rule and the number that failed it. Nothing failing
 * yields PASS. (Customer confirmation is a further gate condition,
 * but it is not this function's input: the runner seeks it only
 * after a PASS, and the gate report records it.)
 *
 * This function reads no prose. A seat's glowing justification
 * cannot move it; only the filed scores, the pre-gate record, and
 * the objection coverage can.
 *
 * Plain node, no dependencies.
 */
'use strict';

var fs = require('node:fs');
var path = require('node:path');

var RunLog = require('../shared/logRunEvent.js');

var STAGE_NAME = 'computeGateVerdict';
var AGENT_NAME = 'pm-agent';

var DIMENSION_NAMES = [
  'Problem clarity',
  'Accuracy & traceability',
  'Prioritization logic',
  'Measurable success'
];

var VETO_DIMENSION_NAMES = ['Problem clarity', 'Accuracy & traceability'];
var VETO_FLOOR = 4;
var DIMENSION_FLOOR = 3;
var PASS_TOTAL = 15;

/* Computes the gate verdict from the filed records.
 *   inputs.panelRecord — { medians, total }
 *   inputs.pregateRecord — { outcome } ('match' | 'majority-mismatch')
 *   inputs.objections — [ { id, ... } ]
 *   inputs.answeredObjectionIds — [ 'OBJ-1', ... ]
 * Returns { verdict, reasons, medians, total, unansweredObjectionIds }
 * where verdict is 'PASS' | 'REVISE' | 'RETURN TO DISCOVERY' and
 * reasons names every failed rule (empty on PASS). */
function computeGateVerdict(inputs) {
  var medians = inputs.panelRecord.medians;
  var total = inputs.panelRecord.total;
  var reasons = [];

  var unansweredObjectionIds = inputs.objections
    .map(function (objection) { return objection.id; })
    .filter(function (objectionId) { return inputs.answeredObjectionIds.indexOf(objectionId) === -1; });

  if (inputs.pregateRecord.outcome === 'majority-mismatch') {
    reasons.push('Right Problem pre-gate (Step 0b): a majority of seats named a different top problem than the package declares — the run returns to discovery, unscored.');
    return {
      verdict: 'RETURN TO DISCOVERY',
      reasons: reasons,
      medians: medians,
      total: total,
      unansweredObjectionIds: unansweredObjectionIds
    };
  }

  VETO_DIMENSION_NAMES.forEach(function (dimensionName) {
    if (medians[dimensionName] < VETO_FLOOR) {
      reasons.push(dimensionName + ' is a veto dimension with a floor of 4; its median is ' + medians[dimensionName] + '.');
    }
  });
  DIMENSION_NAMES.forEach(function (dimensionName) {
    if (VETO_DIMENSION_NAMES.indexOf(dimensionName) !== -1) return;
    if (medians[dimensionName] < DIMENSION_FLOOR) {
      reasons.push(dimensionName + ' has a floor of 3; its median is ' + medians[dimensionName] + '.');
    }
  });
  if (total < PASS_TOTAL) {
    reasons.push('The panel total is ' + total + ' of 20; a pass needs 15 or higher.');
  }
  unansweredObjectionIds.forEach(function (objectionId) {
    reasons.push('Challenger objection ' + objectionId + ' has no answer on file; an unanswered objection blocks a pass.');
  });

  return {
    verdict: reasons.length === 0 ? 'PASS' : 'REVISE',
    reasons: reasons,
    medians: medians,
    total: total,
    unansweredObjectionIds: unansweredObjectionIds
  };
}

/* The short rules version ('v1.3') from the full label the runner
 * carries ('IntentGate Standard v1.3'): the label's last word. The
 * verdict JSON files it so every artifact in a run states which
 * standard version scored it. */
function standardVersionShort(standardVersionLabel) {
  var label = typeof standardVersionLabel === 'string' ? standardVersionLabel : '';
  var parts = label.split(/\s+/).filter(function (part) { return part.length > 0; });
  return parts.length ? parts[parts.length - 1] : label;
}

/* Runs the verdict stage: reads the filed records, computes the
 * verdict, and writes <runDir>/gate-verdict.json. The filed verdict
 * carries a standardVersion field (e.g. 'v1.3') naming the rules
 * version it was computed under; the pure verdict function above is
 * untouched — this is the stage's filing label only.
 *   context.runDir, context.standardVersion
 * Returns the verdict object. Skips (idempotently) when the verdict
 * file already exists. */
function runComputeGateVerdictStage(context) {
  var verdictPath = path.join(context.runDir, 'gate-verdict.json');
  if (fs.existsSync(verdictPath)) {
    var existing = JSON.parse(fs.readFileSync(verdictPath, 'utf8'));
    RunLog.logRunEvent(context.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-skipped',
      inputs: [verdictPath], outputs: [existing.verdict], outcome: 'skipped',
      detail: 'Gate verdict already computed: ' + existing.verdict + '.'
    });
    return existing;
  }

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-started',
    inputs: ['panel-record.json', 'pregate-record.json', 'challenger-record.json', 'challenger-answers-record.json'],
    outputs: [], outcome: 'ok',
    detail: 'Computing the verdict from the filed scores, the pre-gate record, and the Challenger coverage — the standard\'s pass rule, mechanically.'
  });

  var panelRecord = JSON.parse(fs.readFileSync(path.join(context.runDir, 'panel-record.json'), 'utf8'));
  var pregateRecord = JSON.parse(fs.readFileSync(path.join(context.runDir, 'pregate-record.json'), 'utf8'));
  var challengerRecord = JSON.parse(fs.readFileSync(path.join(context.runDir, 'challenger-record.json'), 'utf8'));
  var answersRecord = JSON.parse(fs.readFileSync(path.join(context.runDir, 'challenger-answers-record.json'), 'utf8'));

  var verdict = computeGateVerdict({
    panelRecord: panelRecord,
    pregateRecord: pregateRecord,
    objections: challengerRecord.objections,
    answeredObjectionIds: answersRecord.answeredObjectionIds
  });

  verdict.standardVersion = standardVersionShort(context.standardVersion);

  fs.writeFileSync(verdictPath, JSON.stringify(verdict, null, 2) + '\n');

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-completed',
    inputs: ['panel-record.json', 'pregate-record.json', 'challenger-record.json', 'challenger-answers-record.json'],
    outputs: [verdictPath], outcome: verdict.verdict,
    detail: 'Verdict: ' + verdict.verdict + ' — total ' + verdict.total + ' of 20' +
      (verdict.reasons.length ? '; reasons: ' + verdict.reasons.join(' | ') : '; every rule in the pass rule holds.')
  });
  return verdict;
}

module.exports = {
  DIMENSION_NAMES: DIMENSION_NAMES,
  VETO_DIMENSION_NAMES: VETO_DIMENSION_NAMES,
  VETO_FLOOR: VETO_FLOOR,
  DIMENSION_FLOOR: DIMENSION_FLOOR,
  PASS_TOTAL: PASS_TOTAL,
  computeGateVerdict: computeGateVerdict,
  runComputeGateVerdictStage: runComputeGateVerdictStage
};
