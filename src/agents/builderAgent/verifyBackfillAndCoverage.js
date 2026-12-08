/*
 * verifyBackfillAndCoverage.js — Act 2, stage 9: verify the fix
 * against the stored extract (the builder's coding loop, Decision
 * Log P-006: backfill / verify).
 *
 * "Backfill" for this pipeline means: re-run the fixed transform
 * over the stored extract and confirm every deal the extract holds
 * is now counted — nothing silently dropped remains. The check is
 * mechanical and domain-free: it loads the target's own modules,
 * runs its transform over its stored data, and compares the counted
 * deals and their total against the full extract. Any deal left
 * uncounted fails the verification, by name.
 *
 * Plain node, no dependencies.
 */
'use strict';

var fs = require('node:fs');
var path = require('node:path');

var RunLog = require('../shared/logRunEvent.js');
var Reproduce = require('./reproducePipelineFailure.js');

var STAGE_NAME = 'verifyBackfillAndCoverage';
var AGENT_NAME = 'builder-agent';

/* Verifies the backfill over a target folder, through the target's
 * own modules (extract.loadDeals, transform.countedDeals,
 * coverage.computeCoverage).
 *   targetDir — the fixed pipeline target copy
 * Returns { verified, totalDealsInExtract, countedDeals,
 * uncountedDealIds, extractTotalAmount, countedTotalAmount,
 * coverageAfter }. Any uncounted deal, a throw from the transform
 * (the loud check firing on stored data), or a counted total below
 * the extract total makes verified false. */
function verifyBackfillOverTarget(targetDir) {
  var extractModule = require(path.join(targetDir, 'extract.js'));
  var transformModule = require(path.join(targetDir, 'transform.js'));
  var coverageModule = require(path.join(targetDir, 'coverage.js'));

  var allDeals = extractModule.loadDeals();
  var counted = transformModule.countedDeals(allDeals);
  var countedIds = {};
  counted.forEach(function (deal) { countedIds[deal.id] = true; });
  var uncountedDealIds = allDeals
    .filter(function (deal) { return !countedIds[deal.id]; })
    .map(function (deal) { return deal.id; });

  function sumAmounts(dealList) {
    return dealList.reduce(function (sum, deal) { return sum + deal.amount; }, 0);
  }
  var extractTotalAmount = sumAmounts(allDeals);
  var countedTotalAmount = sumAmounts(counted);
  var summary = coverageModule.computeCoverage(allDeals);

  return {
    verified: uncountedDealIds.length === 0 && countedTotalAmount === extractTotalAmount,
    totalDealsInExtract: allDeals.length,
    countedDeals: counted.length,
    uncountedDealIds: uncountedDealIds,
    extractTotalAmount: extractTotalAmount,
    countedTotalAmount: countedTotalAmount,
    coverageAfter: summary.coverage
  };
}

/* Runs the verification stage.
 *   context.runDir, targetDir
 * Writes backfill-verification.json and returns the verification
 * object. Skips when the record already exists. */
function runVerifyBackfillAndCoverageStage(context, targetDir) {
  var recordPath = path.join(context.runDir, 'backfill-verification.json');
  if (fs.existsSync(recordPath)) {
    var existing = JSON.parse(fs.readFileSync(recordPath, 'utf8'));
    RunLog.logRunEvent(context.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-skipped',
      inputs: [recordPath], outputs: [existing.verified ? 'verified' : 'not verified'], outcome: 'skipped',
      detail: 'Backfill verification already filed: ' + existing.countedDeals + ' of ' + existing.totalDealsInExtract + ' deals counted.'
    });
    return existing;
  }

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-started',
    inputs: [targetDir], outputs: [], outcome: 'ok',
    detail: 'Verifying the backfill: the fixed transform re-run over the stored extract must count every deal.'
  });

  var verification;
  try {
    verification = verifyBackfillOverTarget(targetDir);
  } catch (err) {
    verification = {
      verified: false,
      error: err.message,
      totalDealsInExtract: null,
      countedDeals: null,
      uncountedDealIds: [],
      extractTotalAmount: null,
      countedTotalAmount: null,
      coverageAfter: null
    };
  }
  /* The pipeline's own reported number joins the record: */
  var pipelineRun = Reproduce.runNodeScript(path.join(targetDir, 'run.js'), targetDir);
  var reportedCoverage = Reproduce.parseReportedCoverage(pipelineRun.outputText);
  verification.reportedCoverage = reportedCoverage;
  fs.writeFileSync(recordPath, JSON.stringify(verification, null, 2) + '\n');

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-completed',
    inputs: [targetDir], outputs: [recordPath],
    outcome: verification.verified ? 'verified' : 'not-verified',
    detail: verification.verified
      ? 'Backfill verified: all ' + verification.totalDealsInExtract + ' deals in the extract are counted ($' + verification.countedTotalAmount + ' of $' + verification.extractTotalAmount + '); the pipeline reports coverage ' + (reportedCoverage === null ? '(none)' : reportedCoverage.toFixed(2) + 'x') + '.'
      : 'Backfill NOT verified: ' + (verification.error ? verification.error : verification.uncountedDealIds.length + ' deal(s) still uncounted: ' + verification.uncountedDealIds.slice(0, 5).join(', ') + (verification.uncountedDealIds.length > 5 ? ', …' : '')) + '.'
  });
  return verification;
}

module.exports = {
  verifyBackfillOverTarget: verifyBackfillOverTarget,
  runVerifyBackfillAndCoverageStage: runVerifyBackfillAndCoverageStage
};
