'use strict';

/* Offline recovery regression for the real PM and builder runners and driver. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { drive } = require('./run-with-provider');

const root = path.resolve(__dirname, '..');
const fixtures = path.join(root, 'src/agents/tests/stub-fixtures');
const interruptionExitCode = 75;

/** Run one driver process with canned answers, exiting before filing a selected answer. */
async function runDriver(bot, folder, interruptAt) {
  const runDir = path.join(folder, bot);
  const args = ['--run-dir', runDir];
  if (bot === 'pm') {
    args.push('--use-case', path.join(root, 'simulation'), '--standard-version', 'IntentGate Standard v1.3');
  } else {
    args.push('--handoff', path.join(folder, 'pm/handoff'), '--target', path.join(folder, 'target'));
  }
  const summary = await drive(bot, args, {
    name: 'openai',
    model: 'offline-meridian-fixture',
    async answer(prompt) {
      const calls = path.join(runDir, 'mind-calls');
      const pending = fs.readdirSync(calls)
        .filter(name => name.endsWith('.request.md'))
        .map(name => name.slice(0, -'.request.md'.length))
        .filter(id => !fs.existsSync(path.join(calls, id + '.response.md')));
      assert.equal(pending.length, 1);
      const [id] = pending;
      assert.equal(prompt, fs.readFileSync(path.join(calls, id + '.request.md'), 'utf8'));
      if (id === interruptAt) process.exit(interruptionExitCode);
      return { answer: fs.readFileSync(path.join(fixtures, id + '.response.md'), 'utf8').trimEnd(), usage: null };
    }
  });
  process.stdout.write('RECOVERY SUMMARY: ' + JSON.stringify(summary) + '\n');
}

/** Launch a fresh driver process and check its exit or parse its summary. */
function invoke(bot, folder, interruptAt) {
  const result = spawnSync(process.execPath, [__filename, '--driver', bot, folder, ...(interruptAt ? [interruptAt] : [])],
    { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (result.error) throw result.error;
  assert.equal(result.status, interruptAt ? interruptionExitCode : 0, result.stderr + '\n' + result.stdout.slice(-4000));
  if (interruptAt) return;
  const prefix = 'RECOVERY SUMMARY: ';
  const line = result.stdout.split('\n').findLast(entry => entry.startsWith(prefix));
  assert.ok(line, 'Missing driver summary');
  return JSON.parse(line.slice(prefix.length));
}

/** Snapshot a model request, simulate a driver exit, and check it remains unanswered. */
function interrupt(bot, folder, id) {
  invoke(bot, folder, id);
  const request = path.join(folder, bot, 'mind-calls', id + '.request.md');
  assert.ok(fs.existsSync(request));
  assert.equal(fs.existsSync(request.replace(/\.request\.md$/, '.response.md')), false);
  return { request, bytes: fs.readFileSync(request) };
}

/** Return the comparison artifacts, excluding event timestamps and run metadata. */
function snapshot(folder) {
  const paths = [
    'pm/gate-verdict.json', 'pm/handoff/customer-intent-package.md',
    'builder/commitment-record.md', 'builder/backfill-verification.json',
    'target/transform.js', 'target/tests/run-tests.js'
  ];
  for (const directory of ['pm/mind-calls', 'builder/mind-calls', 'pm/frozen-evidence']) {
    for (const file of fs.readdirSync(path.join(folder, directory)).sort()) {
      if (file.endsWith('.md')) paths.push(directory + '/' + file);
    }
  }
  return Object.fromEntries(paths.map(file => [file, fs.readFileSync(path.join(folder, file), 'utf8')]));
}

/** Compare a normal replay with an interrupted replay in the same absolute paths. */
function verifyRecovery() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'meridian-restart-'));
  try {
    let baseline;
    for (const interrupted of [false, true]) {
      const target = path.join(folder, 'target');
      fs.cpSync(path.join(root, 'src/pipeline-target'), target, { recursive: true });
      for (const [fixture, destination] of [['transform.js', 'transform.js'], ['run-tests.js', 'tests/run-tests.js']]) {
        fs.copyFileSync(path.join(root, 'benchmarks/meridian/pre-fix', fixture), path.join(target, destination));
      }
      const pmPause = interrupted ? interrupt('pm', folder, 'challenger') : null;
      assert.equal(invoke('pm', folder).status, 'PARKED_AT_CONFIRMATION');
      assert.equal(fs.existsSync(path.join(folder, 'pm/handoff')), false);
      if (pmPause) assert.deepEqual(fs.readFileSync(pmPause.request), pmPause.bytes);
      fs.writeFileSync(path.join(folder, 'pm/confirmation-decision.json'), '{"decision":"confirm"}');
      assert.equal(invoke('pm', folder).verdict, 'PASS');

      const negotiationPause = interrupted ? interrupt('builder', folder, 'product-response') : null;
      const buildPause = interrupted ? interrupt('builder', folder, 'patch-round-2') : null;
      assert.equal(invoke('builder', folder).status, 'COMPLETE');
      for (const pause of [negotiationPause, buildPause].filter(Boolean)) {
        assert.deepEqual(fs.readFileSync(pause.request), pause.bytes);
      }
      execFileSync(process.execPath, [path.join(target, 'tests/run-tests.js')]);
      const result = snapshot(folder);
      const verification = JSON.parse(result['builder/backfill-verification.json']);
      assert.equal(verification.coverageAfter, 3.4);
      assert.equal(verification.countedDeals, 88);
      if (interrupted) {
        assert.deepEqual(Object.keys(result), Object.keys(baseline));
        for (const file of Object.keys(result)) assert.equal(result[file], baseline[file], file);
        console.log('Restart recovery passed: ' + Object.keys(result).length + ' matching artifacts; 88 deals at 3.40x.');
      } else {
        baseline = result;
        for (const directory of ['pm', 'builder', 'target']) {
          fs.rmSync(path.join(folder, directory), { recursive: true, force: true });
        }
      }
    }
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

if (process.argv[2] === '--driver') {
  runDriver(...process.argv.slice(3)).catch(error => { console.error(error); process.exitCode = 1; });
} else {
  verifyRecovery();
}
