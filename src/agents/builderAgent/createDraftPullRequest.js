/*
 * createDraftPullRequest.js — Act 2, final stage: the builder agent
 * opens its draft pull request (Decision Log P-019).
 *
 * The builder's final act: the fix is applied and verified in its
 * target copy; this stage carries the changed target files to the
 * repository on a caller-named branch and opens a DRAFT pull
 * request holding the diff and the build report. The guardrails
 * from P-019 hold here, mechanically:
 *   - only the target folder's files travel, placed under the
 *     target's repository paths — nothing else in the repo is
 *     touched;
 *   - the pull request is a draft (the draft flag is passed, and
 *     the caller-supplied title carries the DRAFT wording);
 *   - MERGE STAYS HUMAN, ALWAYS — this module has no merge path.
 *
 * The route is the project's own git workflow: the GitHub
 * connector CLI (/opt/hatch/bin/github) — a push-files snapshot,
 * then the create_pull_request tool. After a confirmed push, the
 * commit SHA is appended to the project's snapshot sync record.
 *
 * Plain node, no dependencies.
 */
'use strict';

var childProcess = require('node:child_process');
var fs = require('node:fs');
var os = require('node:os');
var path = require('node:path');

var RunLog = require('../shared/logRunEvent.js');

var STAGE_NAME = 'createDraftPullRequest';
var AGENT_NAME = 'builder-agent';
var GITHUB_CLI_PATH = '/opt/hatch/bin/github';

/* Extracts the result text from a connector CLI envelope: the CLI
 * prints one JSON object { ok, result: { content: [ { text } ] } }.
 * Returns the parsed inner result, or throws naming the failure. */
function parseConnectorResult(cliStdout, actionDescription) {
  var envelope;
  try {
    envelope = JSON.parse(cliStdout);
  } catch (err) {
    throw new Error(actionDescription + ': the connector CLI returned unparseable output: ' + cliStdout.slice(0, 300));
  }
  if (!envelope.ok) {
    throw new Error(actionDescription + ': the connector CLI reported failure: ' + cliStdout.slice(0, 300));
  }
  var text = envelope.result && envelope.result.content && envelope.result.content[0] && envelope.result.content[0].text;
  if (typeof text !== 'string') {
    throw new Error(actionDescription + ': the connector result carried no text payload.');
  }
  try {
    return JSON.parse(text);
  } catch (err) {
    return { rawText: text };
  }
}

/* Finds a full 40-character commit SHA anywhere in a value's JSON
 * rendering (the push_files result shape is the server's, so the
 * machinery reads the SHA out of whatever came back). Returns the
 * SHA or null. */
function findCommitSha(value) {
  var rendered = JSON.stringify(value);
  var match = /[0-9a-f]{40}/.exec(rendered);
  return match ? match[0] : null;
}

/* Runs the connector CLI synchronously and returns its stdout.
 * Throws with the CLI's own output when it exits non-zero. */
function runConnectorCli(argumentList, actionDescription) {
  var result = childProcess.spawnSync(GITHUB_CLI_PATH, argumentList, { encoding: 'utf8' });
  if (result.status !== 0) {
    throw new Error(actionDescription + ': connector CLI exited ' + result.status + ' — ' + ((result.stderr || '') + (result.stdout || '')).slice(0, 500));
  }
  return result.stdout;
}

/* Opens the draft pull request.
 *   options.runDir           — the builder run folder (for the log
 *     and the pull-request record)
 *   options.owner, options.repo — the repository
 *   options.branchName       — the branch to create (caller-named)
 *   options.baseBranch       — the base branch ('main')
 *   options.pullRequestTitle — carries the DRAFT wording
 *   options.pullRequestBody  — the body (the build report summary)
 *   options.stagingSourceDir — a folder holding the changed files at
 *     their REPOSITORY paths (the caller stages the target copy's
 *     files there; the working tree is never mutated)
 *   options.repositoryPaths  — the repository-relative paths staged
 *   options.syncRecordPath   — the project's snapshot sync record
 * Returns { pullRequestUrl, pullRequestNumber, commitSha }.
 * Skips when pull-request-record.json already exists in the run
 * folder — re-running never opens a second pull request. */
function createDraftPullRequest(options) {
  var recordPath = path.join(options.runDir, 'pull-request-record.json');
  if (fs.existsSync(recordPath)) {
    var existing = JSON.parse(fs.readFileSync(recordPath, 'utf8'));
    RunLog.logRunEvent(options.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-skipped',
      inputs: [recordPath], outputs: [existing.pullRequestUrl], outcome: 'skipped',
      detail: 'The draft pull request is already open: ' + existing.pullRequestUrl + ' — never opened twice.'
    });
    return existing;
  }

  RunLog.logRunEvent(options.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'pull-request-started',
    inputs: options.repositoryPaths, outputs: [options.branchName], outcome: 'ok',
    detail: 'Opening the draft pull request on branch "' + options.branchName + '" with ' + options.repositoryPaths.length + ' file(s) — target files only.'
  });

  /* 1. Push the snapshot. The paths manifest is a NUL-delimited
   * file OUTSIDE the source folder (the connector's convention). */
  var manifestDir = fs.mkdtempSync(path.join(os.tmpdir(), 'builder-pr-manifest-'));
  var manifestPath = path.join(manifestDir, 'paths.bin');
  fs.writeFileSync(manifestPath, Buffer.from(options.repositoryPaths.join('\0') + '\0', 'utf8'));
  var pushStdout = runConnectorCli([
    'push-files',
    '--owner', options.owner,
    '--repo', options.repo,
    '--branch', options.branchName,
    '--message', options.pullRequestTitle,
    '--source-dir', options.stagingSourceDir,
    '--paths-file', manifestPath
  ], 'push-files for branch ' + options.branchName);
  var pushResult = parseConnectorResult(pushStdout, 'push-files for branch ' + options.branchName);
  var commitSha = findCommitSha(pushResult);
  if (!commitSha) {
    throw new Error('push-files for branch ' + options.branchName + ': no commit SHA found in the connector result; treating the push as unconfirmed.');
  }

  /* 2. Record the confirmed push in the project's sync record. */
  if (options.syncRecordPath && fs.existsSync(options.syncRecordPath)) {
    var syncRecord = JSON.parse(fs.readFileSync(options.syncRecordPath, 'utf8'));
    syncRecord.push({
      date: new Date().toISOString().slice(0, 10),
      branch: options.branchName,
      files: options.repositoryPaths,
      sha: commitSha,
      note: 'Builder agent draft-PR snapshot (stub proof): ' + options.pullRequestTitle
    });
    fs.writeFileSync(options.syncRecordPath, JSON.stringify(syncRecord, null, 2) + '\n');
  }

  /* 3. Open the draft pull request. */
  var createStdout = runConnectorCli([
    'call-tool',
    '--name', 'create_pull_request',
    '--arguments-json', JSON.stringify({
      owner: options.owner,
      repo: options.repo,
      title: options.pullRequestTitle,
      head: options.branchName,
      base: options.baseBranch,
      body: options.pullRequestBody,
      draft: true
    })
  ], 'create_pull_request for branch ' + options.branchName);
  var pullRequest = parseConnectorResult(createStdout, 'create_pull_request for branch ' + options.branchName);
  var pullRequestUrl = pullRequest.html_url || pullRequest.url || null;
  if (!pullRequestUrl) {
    throw new Error('create_pull_request for branch ' + options.branchName + ': the result carried no pull request URL.');
  }

  var record = {
    pullRequestUrl: pullRequestUrl,
    pullRequestNumber: pullRequest.number || null,
    commitSha: commitSha,
    branchName: options.branchName,
    draft: true
  };
  fs.writeFileSync(recordPath, JSON.stringify(record, null, 2) + '\n');

  RunLog.logRunEvent(options.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'pull-request-opened',
    inputs: [options.branchName, 'commit ' + commitSha], outputs: [pullRequestUrl],
    outcome: 'draft-open',
    detail: 'Draft pull request opened: ' + pullRequestUrl + ' (commit ' + commitSha + '). Merge stays human, always — the builder never merges.'
  });
  return record;
}

module.exports = {
  parseConnectorResult: parseConnectorResult,
  findCommitSha: findCommitSha,
  createDraftPullRequest: createDraftPullRequest
};
