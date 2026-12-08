/*
 * answerMindCallsWithStub.js — the stub mind provider.
 *
 * In stub mode this module plays the mind's part in the adapter's
 * file protocol: for every pending mind request in a run folder, it
 * files the canned response that the run's stub-fixture folder holds
 * for that call. Fixture files are named <callId>.response.md and are
 * DATA — the only place canned answers live.
 *
 * This is a provider swap behind the adapter (mind.js) and nothing
 * more: the machinery issues exactly the same requests and validates
 * the answers against exactly the same schemas as it will when a
 * real mind (in-session, or an API provider later) writes the
 * response files instead.
 *
 * Plain node, no dependencies.
 */
'use strict';

var fs = require('node:fs');
var path = require('node:path');

var Validate = require('./validate.js');

/* Files canned answers for every pending mind call in the run.
 *   runDir         — the run folder (its mind-calls/ subfolder is read)
 *   stubFixtureDir — folder holding <callId>.response.md fixtures
 * A call counts as pending when its request file exists and no VALID
 * response is filed yet; an invalid filed response is replaced by the
 * fixture when one exists (the retry loop then re-reads it). Calls
 * with no fixture are left pending. Returns the list of callIds this
 * invocation answered. */
function answerPendingMindCallsWithStub(runDir, stubFixtureDir) {
  var mindCallsDir = path.join(runDir, 'mind-calls');
  if (!fs.existsSync(mindCallsDir)) return [];
  var answeredCallIds = [];

  fs.readdirSync(mindCallsDir).forEach(function (entryName) {
    var requestMatch = /^(.+)\.request\.md$/.exec(entryName);
    if (!requestMatch) return;
    var callId = requestMatch[1];

    var metaPath = path.join(mindCallsDir, callId + '.meta.json');
    var responsePath = path.join(mindCallsDir, callId + '.response.md');
    if (!fs.existsSync(metaPath)) return;
    var meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));

    if (fs.existsSync(responsePath)) {
      var existing = Validate.validateResponse(meta.schema, fs.readFileSync(responsePath, 'utf8'));
      if (existing.ok) return; /* a valid answer is already filed */
    }

    var fixturePath = path.join(stubFixtureDir, callId + '.response.md');
    if (!fs.existsSync(fixturePath)) return;
    fs.copyFileSync(fixturePath, responsePath);
    answeredCallIds.push(callId);
  });

  return answeredCallIds;
}

module.exports = {
  answerPendingMindCallsWithStub: answerPendingMindCallsWithStub
};
