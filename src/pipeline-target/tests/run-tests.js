/*
 * run-tests.js — tests pinning the planted-bug pipeline to the
 * October incident's numbers.
 *
 * Plain node, node:assert only — no framework, no npm installs.
 *
 *   (a) the fixed pipeline reports coverage 3.4x — the fix
 *   (b) the full data sums to 3.4x when ALL closed deals count
 *   (c) exactly 41 deals carry the renamed stage "Closed-Won",
 *       summing to exactly $500,000
 *
 * These tests describe the data and the fixed behavior on purpose:
 * test (a) pinned the buggy 2.9x before the fix and now pins the
 * fixed 3.4x; (b) and (c) pin the data the fix is measured against.
 *
 * Run:  node tests/run-tests.js     (from src/pipeline-target/)
 */
'use strict';

const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

const { loadDeals } = require('../extract');
const { countedDeals, OPEN_STAGES } = require('../transform');
const { computeCoverage, QUOTA } = require('../coverage');

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log('ok - ' + name);
}

const deals = loadDeals();
const sum = (list) => list.reduce((a, d) => a + d.amount, 0);

test('(a) the fixed pipeline reports coverage of 3.4x', () => {
  const result = computeCoverage(deals);
  assert.strictEqual(result.countedDeals, 88);
  assert.strictEqual(result.countedTotal, 3400000);
  assert.ok(Math.abs(result.coverage - 3.4) < 1e-9, 'coverage was ' + result.coverage);
  const out = execFileSync('node', [path.join(__dirname, '..', 'run.js')], { encoding: 'utf8' });
  assert.ok(out.indexOf('3.4') !== -1, 'run.js output did not report 3.4: ' + out);
});

test('(b) the full data sums to 3.4x when all closed deals are counted', () => {
  const allClosedCounted = deals.filter(
    (d) => OPEN_STAGES.indexOf(d.stage) !== -1 || d.stage === 'Closed Won' || d.stage === 'Closed-Won'
  );
  assert.strictEqual(sum(allClosedCounted), 3400000);
  assert.ok(Math.abs(sum(allClosedCounted) / QUOTA - 3.4) < 1e-9);
  assert.strictEqual(sum(deals), 3400000);
});

test('(c) exactly 41 deals carry stage "Closed-Won", summing to $500,000', () => {
  const renamed = deals.filter((d) => d.stage === 'Closed-Won');
  assert.strictEqual(renamed.length, 41);
  assert.strictEqual(sum(renamed), 500000);
  // and the fixed transform counts all of them
  const counted = countedDeals(deals);
  assert.strictEqual(counted.filter((d) => d.stage === 'Closed-Won').length, 41);
});

console.log(`\n${passed} passed, 0 failed`);
