/*
 * run.js — run the pipeline end to end: extract, transform, coverage.
 *
 * Run:  node run.js     (from src/pipeline-target/)
 */
'use strict';

const { loadDeals } = require('./extract');
const { computeCoverage } = require('./coverage');

const result = computeCoverage(loadDeals());

console.log(`Deals counted toward coverage: ${result.countedDeals}`);
console.log(
  `Pipeline coverage: ${result.coverage.toFixed(2)}x ` +
  `($${result.countedTotal.toLocaleString('en-US')} counted against a quota of $${result.quota.toLocaleString('en-US')})`
);
