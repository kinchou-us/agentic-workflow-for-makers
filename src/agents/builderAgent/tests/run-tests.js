/*
 * Builder agent unit tests — plain node, trust-view harness style:
 * run `node run-tests.js`; it prints one line per test and a
 * summary, and exits non-zero on any failure.
 *
 * Covered here: receiveAndValidateHandoff's receipt rules — the
 * hand-off contract is exactly two files and a PASS gate report;
 * anything else is refused with the problems named. (The build
 * loop itself is covered end to end by the stub proofs:
 * src/agents/tests/run-stub-proofs.js.)
 */
'use strict';

var assert = require('node:assert');

var fs = require('node:fs');
var os = require('node:os');
var path = require('node:path');
var Diagnose = require('../diagnosePipelineFailure.js');
var ApplyPatch = require('../applyPatchToTarget.js');

var Builder = require('../runBuilderAgent.js');
var ReceiveHandoff = require('../receiveAndValidateHandoff.js');

var tests = [];
function test(name, runTestBody) { tests.push({ name: name, run: runTestBody }); }

var PASS_REPORT = '# Gate Report\n\n**Verdict: PASS**\n';
var REVISE_REPORT = '# Gate Report\n\n**Verdict: REVISE**\n';

test('handoff: exactly the two contract files with a PASS report is valid', function () {
  var validation = ReceiveHandoff.validateHandoffContents(
    ['customer-intent-package.md', 'gate-report.md'], PASS_REPORT);
  assert.strictEqual(validation.valid, true);
  assert.deepStrictEqual(validation.problems, []);
});

test('handoff: a missing contract file is refused and named', function () {
  var validation = ReceiveHandoff.validateHandoffContents(['gate-report.md'], PASS_REPORT);
  assert.strictEqual(validation.valid, false);
  assert.ok(validation.problems.some(function (problem) { return /missing customer-intent-package\.md/.test(problem); }));
});

test('handoff: an unexpected third file is refused and named', function () {
  var validation = ReceiveHandoff.validateHandoffContents(
    ['customer-intent-package.md', 'gate-report.md', 'notes.md'], PASS_REPORT);
  assert.strictEqual(validation.valid, false);
  assert.ok(validation.problems.some(function (problem) { return /unexpected file: notes\.md/.test(problem); }));
});

test('handoff: a gate report without a PASS verdict is refused', function () {
  var validation = ReceiveHandoff.validateHandoffContents(
    ['customer-intent-package.md', 'gate-report.md'], REVISE_REPORT);
  assert.strictEqual(validation.valid, false);
  assert.ok(validation.problems.some(function (problem) { return /not carry a PASS verdict/.test(problem); }));
});

test('repair rejects a repository-relative diagnosis and patch without creating a nested file', function () {
  var scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'builder-target-test-'));
  try {
    var target = path.join(scratch, 'target');
    var runDir = path.join(scratch, 'run');
    var fixtures = path.join(scratch, 'fixtures');
    [target, runDir, fixtures].forEach(function (dir) { fs.mkdirSync(dir); });
    var original = path.join(target, 'transform.js');
    var wrong = 'src/pipeline-target/transform.js';
    fs.writeFileSync(original, 'original');
    fs.writeFileSync(path.join(runDir, 'commitment-record.md'), 'Commitment');
    fs.writeFileSync(path.join(runDir, 'reproduction-record.json'), JSON.stringify({ pipelineOutput: '2.90x', coverageBefore: 2.9 }));
    /**
     * Supply the canned model answer for one builder call.
     * @param {string} callId - Call identifier used to locate the fixture.
     * @param {object} fields - Model fields to write inside the JSON block.
     * @returns {void}
     */
    function fileAnswer(callId, fields) {
      fs.writeFileSync(path.join(fixtures, callId + '.response.md'), '\x60\x60\x60json\n' + JSON.stringify(fields) + '\n\x60\x60\x60\n');
    }
    var context = { runDir: runDir, mindMode: 'stub', stubFixtureDir: fixtures };
    var diagnosis = { file: wrong, line_hint: 'stage check', root_cause: 'stage mismatch', evidence: 'reproduced' };
    fileAnswer('diagnosis', diagnosis);
    assert.strictEqual(Diagnose.runDiagnosePipelineFailureStage(context, 1, target).outcome, 'refused');
    assert.strictEqual(fs.existsSync(path.join(runDir, 'diagnosis-round-1.json')), false);
    diagnosis.file = 'transform.js';
    var patch = { file: wrong, replacement: 'replacement', explanation: 'repair stage check', requirement_ids: ['R1'] };
    fileAnswer('patch', patch);
    assert.strictEqual(ApplyPatch.runApplyPatchToTargetStage(context, 1, diagnosis, target).outcome, 'refused');
    assert.strictEqual(fs.existsSync(path.join(target, wrong)), false);
    assert.strictEqual(fs.existsSync(path.join(runDir, 'patch-round-1.json')), false);
    assert.strictEqual(fs.readFileSync(original, 'utf8'), 'original');
    var events = fs.readFileSync(path.join(runDir, 'run-log.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
    ['diagnosis-target-refused', 'patch-refused'].forEach(function (name) {
      assert.ok(events.some(function (event) { return event.event === name && event.detail.includes(wrong); }));
    });
    patch.file = 'transform.js';
    fileAnswer('patch-round-2', patch);
    assert.strictEqual(ApplyPatch.runApplyPatchToTargetStage(context, 2, diagnosis, target).outcome, 'applied');
    assert.strictEqual(fs.readFileSync(original, 'utf8'), 'replacement');
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
});

test('generated stage check accepts clear error wording variations', function () {
  var root = fs.mkdtempSync(path.join(os.tmpdir(), 'stage-check-wording-'));
  try {
    fs.mkdirSync(path.join(root, 'tests'));
    fs.writeFileSync(path.join(root, 'transform.js'), [
      'exports.countsTowardCoverage = function (deal) {',
      '  if (deal.stage === "Closed-Lost") throw new Error("transform.js: unrecognized deal stage: " + deal.stage);',
      '  return true;',
      '};'
    ].join('\n'));
    var checkPath = path.join(root, 'tests', ApplyPatch.REGRESSION_TEST_FILE_NAME);
    fs.writeFileSync(checkPath, ApplyPatch.renderRegressionTestSource());
    var result = require('node:child_process').spawnSync(process.execPath, [checkPath], { encoding: 'utf8' });
    assert.strictEqual(result.status, 0, result.stdout + result.stderr);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('diagnosis uses a failed baseline assertion to guide the next repair round', function () {
  var root = fs.mkdtempSync(path.join(os.tmpdir(), 'builder-diagnosis-test-'));
  try {
    var prompt = Diagnose.assembleDiagnosisPrompt('Commitment', { pipelineOutput: '2.90x', coverageBefore: 2.9 },
      root, 'Only tests/run-tests.js failed: actual 3400000, expected 2900000.');
    assert.match(prompt, /actual 3400000, expected 2900000/);
    assert.match(prompt, /select "tests\/run-tests\.js"/);
    assert.match(prompt, /Preserve the working production repair/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

['without a target', 'with an existing target'].forEach(function (scenario) {
  test('red assessment and PM acceptance decline ' + scenario, function () {
    var root = fs.mkdtempSync(path.join(os.tmpdir(), 'builder-red-test-'));
    try {
      var handoff = path.join(root, 'handoff');
      var run = path.join(root, 'run');
      var fixtures = path.join(root, 'fixtures');
      var target = path.join(root, 'target');
      [handoff, fixtures].forEach(function (folder) { fs.mkdirSync(folder); });
      fs.writeFileSync(path.join(handoff, 'customer-intent-package.md'), '# Customer intent\nSend the dashboard export to the reporting team.');
      fs.writeFileSync(path.join(handoff, 'gate-report.md'), PASS_REPORT);
      var assessment = { verdict: 'red', findings: ['The reporting team owns this export.'], costs: 'No engineering work.', phasing: 'No engineering commitment.' };
      var response = { decision: 'accept', notes: 'Route the export to its owner.', changes_customer_priorities: false };
      fs.writeFileSync(path.join(fixtures, 'assessment.response.md'), '\x60\x60\x60json\n' + JSON.stringify(assessment) + '\n\x60\x60\x60\n');
      fs.writeFileSync(path.join(fixtures, 'product-response.response.md'), '\x60\x60\x60json\n' + JSON.stringify(response) + '\n\x60\x60\x60\n');
      var args = ['--handoff', handoff, '--run-dir', run, '--mind', 'stub', '--stub-fixtures', fixtures];
      if (scenario === 'with an existing target') {
        fs.mkdirSync(target);
        fs.writeFileSync(path.join(target, 'transform.js'), 'unchanged');
        args.push('--target', target);
      }
      assert.strictEqual(Builder.runBuilderAgent(args).status, 'DECLINED');
      assert.strictEqual(Builder.runBuilderAgent(args).status, 'DECLINED');
      assert.match(fs.readFileSync(path.join(run, 'declined-commitment.md'), 'utf8'), /reporting team owns this export/);
      ['commitment-record.md', 'reproduction-record.json', 'patch-round-1.json', 'build-report.md'].forEach(function (name) {
        assert.strictEqual(fs.existsSync(path.join(run, name)), false, name);
      });
      if (fs.existsSync(target)) assert.strictEqual(fs.readFileSync(path.join(target, 'transform.js'), 'utf8'), 'unchanged');
      var events = fs.readFileSync(path.join(run, 'run-log.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
      assert.strictEqual(events.filter(function (event) { return event.event === 'negotiation-declined'; }).length, 1);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});

['red', 'yellow', 'green'].forEach(function (verdict) {
  test('saved ' + verdict + ' commitment only reaches eligible pre-build states', function () {
    var root = fs.mkdtempSync(path.join(os.tmpdir(), 'builder-resume-gate-'));
    try {
      var handoff = path.join(root, 'handoff');
      var run = path.join(root, 'run');
      [handoff, run].forEach(function (folder) { fs.mkdirSync(folder); });
      fs.writeFileSync(path.join(handoff, 'customer-intent-package.md'), '# Customer intent\nRepair the pipeline.');
      fs.writeFileSync(path.join(handoff, 'gate-report.md'), PASS_REPORT);
      var commitment = path.join(run, 'commitment-record.md');
      if (verdict === 'green') {
        var fixtures = path.join(root, 'fixtures');
        fs.mkdirSync(fixtures);
        var assessment = { verdict: 'green', findings: ['Repair is feasible.'], costs: 'One hour.', phasing: 'One phase.' };
        fs.writeFileSync(path.join(fixtures, 'assessment.response.md'),
          '\x60\x60\x60json\n' + JSON.stringify(assessment) + '\n\x60\x60\x60\n');
        assert.strictEqual(Builder.runBuilderAgent(['--handoff', handoff, '--run-dir', run, '--mind', 'stub',
          '--stub-fixtures', fixtures]).status, 'TARGET_REQUIRED');
        assert.match(fs.readFileSync(commitment, 'utf8'), /\*\*Verdict:\*\* green/);
      } else {
        fs.writeFileSync(commitment, '# Commitment Record\n\n## Engineering commitment\n\n- **Verdict:** ' + verdict + '\n');
        var summary = Builder.runBuilderAgent(['--handoff', handoff, '--run-dir', run, '--mind', 'in-session']);
        assert.strictEqual(summary.status, verdict === 'red' ? 'ESCALATED' : 'TARGET_REQUIRED');
        if (verdict === 'red') assert.match(summary.reason, /does not contain an eligible green or yellow verdict/);
      }
      ['reproduction-record.json', 'patch-round-1.json', 'build-report.md'].forEach(function (file) {
        assert.strictEqual(fs.existsSync(path.join(run, file)), false, file);
      });
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});

/* Harness (same shape as the trust view's runner). */
var passed = 0;
var failed = 0;
tests.forEach(function (entry) {
  try {
    entry.run();
    passed++;
    console.log('  ok   ' + entry.name);
  } catch (err) {
    failed++;
    console.log('  FAIL ' + entry.name + ' — ' + err.message);
  }
});
console.log('\n' + passed + ' passed, ' + failed + ' failed, ' + tests.length + ' total');
process.exit(failed === 0 ? 0 : 1);
