/*
 * collectEvidence.js — Act 1, stage 2: the harvest.
 *
 * Implements IntentGate Standard v1.2, Step 0a's routing: the cheap,
 * mechanical collection steps run for every request — the seed
 * evidence the customer has already produced, plus whatever the
 * internal systems hold that the seed evidence points at.
 *
 * Two kinds of input:
 *   - Seed evidence files, copied from the use-case folder into
 *     <runDir>/collection/seed/.
 *   - Mock-system fetches, performed ONLY when the use case's
 *     collection plan names a trigger inside the seed evidence: each
 *     plan entry carries the seed file that names the system and the
 *     exact text in that file which names it. This stage verifies the
 *     trigger (the file is a seed item AND the text appears in it)
 *     before fetching; an entry whose trigger does not check out is
 *     refused and logged, never fetched. Every fetch carries its
 *     reason to the mock server, which logs it beside the data.
 *
 * The collection plan is data (collection-plan.json in the use-case
 * folder), authored when the use case was assembled from the seed
 * evidence. This stage is the machinery that enforces it.
 *
 * Plain node, no dependencies.
 */
'use strict';

var fs = require('node:fs');
var path = require('node:path');

var RunLog = require('../shared/logRunEvent.js');
var MockFetch = require('../shared/fetchFromMockSystem.js');

var STAGE_NAME = 'collectEvidence';
var AGENT_NAME = 'pm-agent';

/* Turns a mock-system request path into a safe file name for the
 * fetched copy: '/messages/list?channel=general' becomes
 * 'messages-list-channel-general.json'. */
function fetchedFileNameForRequestPath(requestPath) {
  var cleaned = requestPath.replace(/^\/+/, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/-+$/, '');
  return cleaned + '.json';
}

/* Checks one collection-plan entry's trigger against the seed
 * evidence: the named trigger file must be one of the seed files,
 * and the named trigger text must appear in it.
 *   seedFileTextsByName — { fileName: fileText }
 * Returns { ok: true } or { ok: false, problem }. */
function checkCollectionPlanTrigger(planEntry, seedFileTextsByName) {
  if (!Object.prototype.hasOwnProperty.call(seedFileTextsByName, planEntry.triggeredByFile)) {
    return { ok: false, problem: 'trigger file "' + planEntry.triggeredByFile + '" is not one of the seed evidence files' };
  }
  if (seedFileTextsByName[planEntry.triggeredByFile].indexOf(planEntry.triggeredByText) === -1) {
    return { ok: false, problem: 'trigger text "' + planEntry.triggeredByText + '" does not appear in ' + planEntry.triggeredByFile };
  }
  return { ok: true };
}

/* Runs the collection stage (async: it performs HTTP fetches).
 *   context.runDir       — the run folder
 *   context.useCaseDir   — the use-case folder (seed files +
 *                          collection-plan.json)
 *   context.seedFileNames — the seed evidence file names to harvest
 *   context.mockBaseUrl  — the mock internal systems base URL
 * Writes collection/seed/*, collection/fetched/*, and
 * collection-record.json. Returns the collection record:
 * { seedItems, fetchesPerformed, fetchesRefused }.
 * Skips (idempotently) when collection-record.json already exists. */
async function runCollectEvidenceStage(context) {
  var recordPath = path.join(context.runDir, 'collection-record.json');
  if (fs.existsSync(recordPath)) {
    var existingRecord = JSON.parse(fs.readFileSync(recordPath, 'utf8'));
    RunLog.logRunEvent(context.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-skipped',
      inputs: [recordPath], outputs: [existingRecord.seedItems.length + ' seed items', existingRecord.fetchesPerformed.length + ' fetches'],
      outcome: 'skipped',
      detail: 'Collection already filed; the harvest is not re-run (re-fetching would double the fetch trail).'
    });
    return existingRecord;
  }

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-started',
    inputs: [context.useCaseDir], outputs: [], outcome: 'ok',
    detail: 'Harvesting the seed evidence and the mock-system material the seed evidence points at.'
  });

  var seedDir = path.join(context.runDir, 'collection', 'seed');
  var fetchedDir = path.join(context.runDir, 'collection', 'fetched');
  fs.mkdirSync(seedDir, { recursive: true });
  fs.mkdirSync(fetchedDir, { recursive: true });

  var seedFileTextsByName = {};
  var seedItems = [];
  context.seedFileNames.forEach(function (fileName) {
    var text = fs.readFileSync(path.join(context.useCaseDir, fileName), 'utf8');
    fs.writeFileSync(path.join(seedDir, fileName), text);
    seedFileTextsByName[fileName] = text;
    seedItems.push(fileName);
    RunLog.logRunEvent(context.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: 'file-written',
      inputs: [path.join(context.useCaseDir, fileName)], outputs: [path.join(seedDir, fileName)],
      outcome: 'ok', detail: 'Seed evidence item harvested: ' + fileName + '.'
    });
  });

  var planPath = path.join(context.useCaseDir, 'collection-plan.json');
  var collectionPlan = JSON.parse(fs.readFileSync(planPath, 'utf8'));
  var fetchesPerformed = [];
  var fetchesRefused = [];

  for (var i = 0; i < collectionPlan.fetches.length; i++) {
    var planEntry = collectionPlan.fetches[i];
    var triggerCheck = checkCollectionPlanTrigger(planEntry, seedFileTextsByName);
    if (!triggerCheck.ok) {
      fetchesRefused.push({ requestPath: planEntry.requestPath, problem: triggerCheck.problem });
      RunLog.logRunEvent(context.runDir, {
        agent: AGENT_NAME, stage: STAGE_NAME, event: 'fetch-refused',
        inputs: [planEntry.requestPath, 'trigger: ' + planEntry.triggeredByFile],
        outputs: [], outcome: 'failed',
        detail: 'Fetch refused: ' + triggerCheck.problem + '. No fetch without a trigger in the seed evidence.'
      });
      continue;
    }
    var fetched = await MockFetch.fetchJsonFromMockSystem(context.mockBaseUrl, planEntry.requestPath, planEntry.reason);
    var fetchedFileName = fetchedFileNameForRequestPath(planEntry.requestPath);
    var fetchedPath = path.join(fetchedDir, fetchedFileName);
    fs.writeFileSync(fetchedPath, JSON.stringify(fetched, null, 2) + '\n');
    fetchesPerformed.push({
      requestPath: planEntry.requestPath,
      reason: planEntry.reason,
      triggeredByFile: planEntry.triggeredByFile,
      triggeredByText: planEntry.triggeredByText,
      savedAs: 'collection/fetched/' + fetchedFileName
    });
    RunLog.logRunEvent(context.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: 'fetch-performed',
      inputs: [planEntry.requestPath, 'trigger: ' + planEntry.triggeredByFile + ' — "' + planEntry.triggeredByText + '"'],
      outputs: [fetchedPath], outcome: 'ok',
      detail: 'Fetched ' + planEntry.requestPath + ' — reason: ' + planEntry.reason
    });
  }

  var record = {
    seedItems: seedItems,
    fetchesPerformed: fetchesPerformed,
    fetchesRefused: fetchesRefused
  };
  fs.writeFileSync(recordPath, JSON.stringify(record, null, 2) + '\n');

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-completed',
    inputs: [planPath], outputs: [recordPath],
    outcome: 'ok',
    detail: 'Harvest complete: ' + seedItems.length + ' seed items, ' + fetchesPerformed.length + ' fetches performed, ' + fetchesRefused.length + ' refused.'
  });
  return record;
}

module.exports = {
  fetchedFileNameForRequestPath: fetchedFileNameForRequestPath,
  checkCollectionPlanTrigger: checkCollectionPlanTrigger,
  runCollectEvidenceStage: runCollectEvidenceStage
};
