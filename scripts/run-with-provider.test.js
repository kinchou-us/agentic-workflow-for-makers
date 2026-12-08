'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { createRequire } = require('node:module');
const { runInThisContext } = require('node:vm');

const driverPath = path.resolve(__dirname, 'run-with-provider.js');

/**
 * Run the real driver against temporary files and scripted runner summaries.
 * Substitute only the child process so the tests can inspect the exact launch
 * arguments and environment without executing either bot.
 */
function createDriverFixture(context, spawnSync) {
  const runDir = fs.mkdtempSync(path.join(os.tmpdir(), 'provider-driver-'));
  context.after(() => fs.rmSync(runDir, { recursive: true, force: true }));
  const module = { exports: {} };
  const requireFromDriver = createRequire(driverPath);
  const load = runInThisContext(
    '(function(require, module, __dirname, process) {\n' +
    fs.readFileSync(driverPath, 'utf8') + '\n})',
    { filename: driverPath }
  );
  const processForDriver = {
    execPath: process.execPath,
    env: { OPENAI_API_KEY: 'openai-test-key', ANTHROPIC_API_KEY: 'anthropic-test-key', KEEP: 'present' },
    stdout: { write() {} },
    stderr: { write() {} }
  };
  load(name => name === 'node:child_process' ? { spawnSync } : requireFromDriver(name),
    module, path.dirname(driverPath), processForDriver);
  return { runDir, drive: module.exports.drive };
}

/** File a request and its metadata as a parked bot would. */
function fileRequest(runDir, id = 'call-1') {
  const directory = path.join(runDir, 'mind-calls');
  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(path.join(directory, id + '.request.md'), 'test prompt');
  fs.writeFileSync(path.join(directory, id + '.meta.json'), '{}');
  return path.join(directory, id + '.response.md');
}

/** Build the child output consumed by the driver. */
function runnerResult(status) {
  return { status: 0, stdout: 'RUN SUMMARY: ' + JSON.stringify({ status, stoppedAtStage: 'test-stage' }) + '\n', stderr: '' };
}

test('files a model answer, resumes the bot and stops for a human decision', async context => {
  let launches = 0;
  const { runDir, drive } = createDriverFixture(context, (_, args, options) => {
    assert.ok(args[0].endsWith('runPmAgent.js'));
    assert.deepEqual(args.slice(-2), ['--mind', 'in-session']);
    assert.deepEqual(options.env, { KEEP: 'present' });
    if (++launches === 1) {
      fileRequest(runDir);
      return runnerResult('AWAITING_MIND');
    }
    assert.equal(fs.readFileSync(path.join(runDir, 'mind-calls/call-1.response.md'), 'utf8'), 'test answer\n');
    return runnerResult('AWAITING_CONFIRMATION');
  });
  const usage = { input_tokens: 10 };
  const provider = { name: 'openai', model: 'test-model', async answer(prompt) {
    assert.equal(prompt, 'test prompt');
    return { answer: 'test answer', usage };
  } };
  assert.equal((await drive('pm', ['--run-dir', runDir], provider)).status, 'AWAITING_CONFIRMATION');
  assert.equal(launches, 2);
  const saved = JSON.parse(fs.readFileSync(path.join(runDir, 'model-provider.json'), 'utf8'));
  assert.deepEqual(saved, { provider: 'openai', model: 'test-model' });
  const log = JSON.parse(fs.readFileSync(path.join(runDir, 'run-log.jsonl'), 'utf8'));
  assert.equal(log.event, 'model-provider-response-filed');
  assert.deepEqual(log.inputs, { callId: 'call-1', ...saved });
  assert.deepEqual(log.outputs.usage, usage);
});

test('leaves a failed provider call unanswered and can retry with the original settings', async context => {
  let responsePath;
  const { runDir, drive } = createDriverFixture(context, () =>
    runnerResult(fs.existsSync(responsePath) ? 'COMPLETED' : 'AWAITING_MIND'));
  responsePath = fileRequest(runDir);
  const args = ['--run-dir', runDir];
  const identity = { name: 'anthropic', model: 'test-model' };
  await assert.rejects(drive('pm', args, { ...identity, async answer() { throw new Error('provider unavailable'); } }),
    /provider unavailable/);
  assert.equal(fs.existsSync(responsePath), false);
  assert.equal(fs.existsSync(path.join(runDir, 'run-log.jsonl')), false);
  for (const changed of [{ name: 'openai' }, { model: 'other-model' }]) {
    await assert.rejects(drive('pm', args, { ...identity, ...changed }), /original provider and model/);
  }
  const summary = await drive('pm', args, { ...identity, async answer() { return { answer: 'ok', usage: null }; } });
  assert.equal(summary.status, 'COMPLETED');
});

test('checks the PM provider before launching the builder', async context => {
  const { runDir, drive } = createDriverFixture(context, (_, args) => {
    assert.ok(args[0].endsWith('runBuilderAgent.js'));
    return runnerResult('COMPLETED');
  });
  const pm = path.join(runDir, 'pm');
  const builder = path.join(runDir, 'builder');
  fs.mkdirSync(pm);
  fs.writeFileSync(path.join(pm, 'model-provider.json'), JSON.stringify({ provider: 'openai', model: 'test-model' }));
  const args = ['--run-dir', builder, '--handoff', path.join(pm, 'handoff')];
  await assert.rejects(drive('builder', args, { name: 'anthropic', model: 'test-model' }), /original provider and model/);
  assert.equal(fs.existsSync(builder), false);
  assert.equal((await drive('builder', args, { name: 'openai', model: 'test-model' })).status, 'COMPLETED');
});

test('rejects ambiguous pending requests before calling the model', async context => {
  const { runDir, drive } = createDriverFixture(context, () => runnerResult('AWAITING_MIND'));
  fileRequest(runDir, 'first');
  fileRequest(runDir, 'second');
  const provider = { name: 'openai', model: 'test-model', async answer() { assert.fail('unexpected model call'); } };
  await assert.rejects(drive('pm', ['--run-dir', runDir], provider), /Expected one unanswered call, found 2/);
});

test('caps model calls even if the runner keeps parking', async context => {
  let launches = 0;
  const { runDir, drive } = createDriverFixture(context, () => {
    fileRequest(runDir, 'call-' + ++launches);
    return runnerResult('AWAITING_MIND');
  });
  let answers = 0;
  const provider = { name: 'openai', model: 'test-model', async answer() { answers++; return { answer: 'ok', usage: null }; } };
  await assert.rejects(drive('pm', ['--run-dir', runDir], provider), /Model call limit reached/);
  assert.equal(answers, 64);
  assert.equal(launches, 65);
  assert.equal(fs.existsSync(path.join(runDir, 'mind-calls/call-65.response.md')), false);
});
