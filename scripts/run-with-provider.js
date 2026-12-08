/*
 * Runs the PM or builder bot with an API-backed model. It answers queued file
 * requests and resumes the runner. Human decisions stay with the operator.
 */
'use strict';

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { createModelProvider } = require('../src/agents/shared/modelProvider');
const { logRunEvent } = require('../src/agents/shared/logRunEvent');

const root = path.resolve(__dirname, '..');
const runners = {
  pm: 'src/agents/pmAgent/runPmAgent.js',
  builder: 'src/agents/builderAgent/runBuilderAgent.js'
};

/**
 * Read a required runner path and resolve it against the current working directory.
 * @param {string[]} args - Arguments forwarded to the bot runner.
 * @param {string} flag - Path flag whose value follows it in the argument list.
 * @returns {string} Absolute path supplied for the flag.
 * @throws {Error} If the flag or its value is missing.
 */
function readRunnerFlag(args, flag) {
  const index = args.indexOf(flag);
  if (index === -1 || !args[index + 1] || args[index + 1].startsWith('--')) {
    throw new Error('The runner requires ' + flag + '.');
  }
  return path.resolve(args[index + 1]);
}

/**
 * Check that the saved and requested provider settings match before resuming.
 * @param {{provider: string, model: string}} record - Settings from the saved run.
 * @param {{provider: string, model: string}} selected - Settings requested for this invocation.
 * @returns {void}
 * @throws {Error} If the provider or model differs.
 */
function checkProvider(record, selected) {
  if (record.provider !== selected.provider || record.model !== selected.model) {
    throw new Error('Resume with the original provider and model, or start a new run.');
  }
}

/**
 * Save provider and model for a new run, or validate the existing record on resume.
 * For a builder run, also check the PM run's record when it exists.
 * @param {string} runDir - Directory that holds this run's record.
 * @param {string|null} handoffDir - PM handoff directory for the builder, or null for the PM bot.
 * @param {{name: string, model: string}} provider - Selected adapter identity. No API key is written.
 * @returns {void}
 * @throws {Error} If settings differ, a record is invalid, or a file operation fails.
 */
function recordProvider(runDir, handoffDir, provider) {
  const selected = { provider: provider.name, model: provider.model };
  const record = path.join(runDir, 'model-provider.json');
  if (handoffDir) {
    const pmRecord = path.join(path.dirname(handoffDir), 'model-provider.json');
    if (fs.existsSync(pmRecord)) checkProvider(JSON.parse(fs.readFileSync(pmRecord, 'utf8')), selected);
  }
  fs.mkdirSync(runDir, { recursive: true });
  try {
    fs.writeFileSync(record, JSON.stringify(selected, null, 2) + '\n', { flag: 'wx' });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    checkProvider(JSON.parse(fs.readFileSync(record, 'utf8')), selected);
  }
}

/**
 * Find an unanswered request with a metadata file and no response file.
 * @param {string} runDir - Directory containing the run's mind-calls folder.
 * @returns {{id: string, request: string, response: string}} Call ID and paths for reading the request and filing the answer.
 * @throws {Error} If there is not exactly one pending call or the folder cannot be read.
 */
function findPendingCall(runDir) {
  const callsDir = path.join(runDir, 'mind-calls');
  const pending = fs.readdirSync(callsDir).filter(file => {
    if (!file.endsWith('.request.md')) return false;
    const id = file.slice(0, -'.request.md'.length);
    return fs.existsSync(path.join(callsDir, id + '.meta.json')) &&
      !fs.existsSync(path.join(callsDir, id + '.response.md'));
  });
  if (pending.length !== 1) throw new Error('Expected one unanswered call, found ' + pending.length + '.');
  const id = pending[0].slice(0, -'.request.md'.length);
  return { id, request: path.join(callsDir, pending[0]), response: path.join(callsDir, id + '.response.md') };
}

/**
 * Run one bot invocation in file-based mind mode and forward its console output.
 * Remove provider keys from the child environment before launching it.
 * @param {string} runner - Absolute path to the PM or builder runner script.
 * @param {string[]} args - CLI arguments to forward to that runner.
 * @returns {{status: string, stoppedAtStage: string}} Parsed run summary, including the current stop status.
 * @throws {Error} If the process fails or its run summary is missing or invalid.
 */
function runStage(runner, args) {
  // The bot runners do not need provider keys, including when the builder runs target tests.
  const { OPENAI_API_KEY, ANTHROPIC_API_KEY, ...env } = process.env;
  const result = spawnSync(process.execPath, [runner, ...args, '--mind', 'in-session'], {
    env, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024
  });
  if (result.error) throw result.error;
  process.stdout.write(result.stdout);
  process.stderr.write(result.stderr);
  if (result.status !== 0) throw new Error('The bot exited before returning a run summary.');
  const summary = result.stdout.split('\n').findLast(line => line.startsWith('RUN SUMMARY: '));
  if (!summary) throw new Error('The bot returned no run summary.');
  return JSON.parse(summary.slice('RUN SUMMARY: '.length));
}

/**
 * Answer model calls until the runner reaches another stop, such as a human
 * decision, validation failure, or completion. File each answer once and cap
 * the loop at 64 calls per invocation. A capped run can be resumed.
 * @param {'pm'|'builder'} runner - Bot to invoke.
 * @param {string[]} args - Bot arguments, including the run directory and builder handoff when applicable.
 * @param {{name: string, model: string, answer: function(string): Promise<{answer: string, usage: object|null}>}} provider - Adapter used for parked calls.
 * @returns {Promise<{status: string, stoppedAtStage: string}>} Latest summary after the bot stops waiting for a model answer.
 * @throws {Error} If configuration, runner, provider, or file operations fail, or the call limit is reached.
 */
async function drive(runner, args, provider) {
  if (args.includes('--mind') || args.some(arg => arg.startsWith('--mind='))) {
    throw new Error('The provider driver sets the model-call mode.');
  }
  const runDir = readRunnerFlag(args, '--run-dir');
  recordProvider(runDir, runner === 'builder' ? readRunnerFlag(args, '--handoff') : null, provider);
  for (let turn = 0; turn <= 64; turn++) {
    const summary = runStage(path.join(root, runners[runner]), args);
    if (summary.status !== 'AWAITING_MIND') return summary;
    if (turn === 64) throw new Error('Model call limit reached; the run can be resumed.');
    const call = findPendingCall(runDir);
    const started = Date.now();
    const { answer, usage } = await provider.answer(fs.readFileSync(call.request, 'utf8'));
    fs.writeFileSync(call.response, answer + '\n', { flag: 'wx' });
    logRunEvent(runDir, {
      agent: runner === 'pm' ? 'pm-agent' : 'builder-agent',
      stage: summary.stoppedAtStage,
      event: 'model-provider-response-filed',
      inputs: { callId: call.id, provider: provider.name, model: provider.model },
      outputs: { durationMs: Date.now() - started, usage },
      detail: 'The provider response was filed for validation.'
    });
  }
}

/**
 * Parse process arguments, create the configured adapter, and run the selected bot.
 * Set a nonzero exit status when the bot reports a mind-call error.
 * @returns {Promise<void>}
 * @throws {Error} If CLI arguments are invalid or the driver rejects.
 */
async function main() {
  const separator = process.argv.indexOf('--', 2);
  if (separator === -1) throw new Error('Usage: node scripts/run-with-provider.js --provider openai|anthropic --model MODEL -- pm|builder RUNNER_ARGS');
  const { values } = parseArgs({
    args: process.argv.slice(2, separator),
    options: { provider: { type: 'string' }, model: { type: 'string' } }
  });
  const [runner, ...args] = process.argv.slice(separator + 1);
  if (!Object.hasOwn(runners, runner)) throw new Error('Select pm or builder.');
  const summary = await drive(runner, args, createModelProvider(values.provider, values.model));
  if (summary.status.startsWith('MIND_CALL_')) process.exitCode = 1;
}

if (require.main === module) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { drive };
