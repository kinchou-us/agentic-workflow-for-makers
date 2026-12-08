/*
 * coverage.js — the pipeline's output step: pipeline coverage is the
 * total value of the deals counted toward coverage, divided by quota.
 */
'use strict';

const { countedDeals } = require('./transform');

const QUOTA = 1000000;

function computeCoverage(deals) {
  const counted = countedDeals(deals);
  const countedTotal = counted.reduce((sum, d) => sum + d.amount, 0);
  return {
    countedDeals: counted.length,
    countedTotal,
    quota: QUOTA,
    coverage: countedTotal / QUOTA
  };
}

module.exports = { computeCoverage, QUOTA };
