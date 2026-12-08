/*
 * freezeEvidenceAndJudgeReadiness.js — Act 1, stage 3: the evidence
 * freeze and the evidence-readiness verdict.
 *
 * Implements IntentGate Standard v1.2, "The evidence freeze":
 * discovery ends at a freeze — the evidence is stored complete and
 * given a version, and only then does drafting begin. Nothing is
 * edited in place after the freeze; a correction would be a new
 * evidence version and a new run.
 *
 * The readiness verdict is the agent-layer machinery requirement
 * that drafting REFUSES on insufficient evidence. It is mechanical:
 * every collected item must be present and non-empty, the
 * originating request must be findable in the collected material,
 * and no planned fetch may stand refused. Anything else is
 * 'insufficient', with the problems named, and the run stops here.
 *
 * Plain node, no dependencies.
 */
'use strict';

var fs = require('node:fs');
var path = require('node:path');

var RunLog = require('../shared/logRunEvent.js');

var STAGE_NAME = 'freezeEvidenceAndJudgeReadiness';
var AGENT_NAME = 'pm-agent';

/* Judges readiness from the collection record and the collected
 * files' sizes.
 *   collectionRecord — the object collectEvidence filed
 *   collectedFileSizesByName — { relativePath: byteSize } for every
 *     file under collection/ (seed and fetched)
 *   originatingRequestId — the request the run is about
 *   fetchedTicketIds — the ticket IDs in the fetched request-tracker
 *     data, when a tickets fetch was performed (else null)
 * Returns { verdict: 'sufficient' | 'insufficient', problems }. */
function judgeEvidenceReadiness(collectionRecord, collectedFileSizesByName, originatingRequestId, fetchedTicketIds) {
  var problems = [];

  Object.keys(collectedFileSizesByName).forEach(function (relativePath) {
    if (collectedFileSizesByName[relativePath] <= 0) {
      problems.push('collected item is empty: ' + relativePath);
    }
  });
  if (collectionRecord.seedItems.length === 0) {
    problems.push('no seed evidence items were collected');
  }
  collectionRecord.fetchesRefused.forEach(function (refused) {
    problems.push('a planned fetch was refused, so its material is missing: ' + refused.requestPath + ' (' + refused.problem + ')');
  });
  if (Array.isArray(fetchedTicketIds) && fetchedTicketIds.indexOf(originatingRequestId) === -1) {
    problems.push('the originating request ' + originatingRequestId + ' is not present in the fetched request-tracker data');
  }

  return {
    verdict: problems.length === 0 ? 'sufficient' : 'insufficient',
    problems: problems
  };
}

/* Reads every frozen evidence item in manifest order and returns
 * the concatenated text, each item under its own heading — the form
 * later stages assemble into mind-call prompts. */
function readFrozenEvidenceText(runDir) {
  var manifest = JSON.parse(fs.readFileSync(path.join(runDir, 'frozen-evidence', 'evidence-manifest.json'), 'utf8'));
  var parts = [];
  manifest.items.forEach(function (item) {
    var text = fs.readFileSync(path.join(runDir, 'frozen-evidence', item.frozenAs), 'utf8');
    parts.push('## Frozen evidence item: ' + item.frozenAs + ' (source: ' + item.source + ')\n\n' + text.trim());
  });
  return parts.join('\n\n---\n\n');
}

/* Runs the freeze stage.
 *   context.runDir    — the run folder
 *   context.evidenceVersion — the version name the freeze carries
 *   context.originatingRequestId — from the intake stage
 * Copies collection/ items into frozen-evidence/, writes
 * evidence-manifest.json and evidence-readiness.md.
 * Returns { verdict, problems, manifest }.
 * Skips (idempotently) when the manifest already exists. */
function runFreezeEvidenceAndJudgeReadinessStage(context) {
  var manifestPath = path.join(context.runDir, 'frozen-evidence', 'evidence-manifest.json');
  var readinessPath = path.join(context.runDir, 'evidence-readiness.md');
  if (fs.existsSync(manifestPath) && fs.existsSync(readinessPath)) {
    var existingManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    RunLog.logRunEvent(context.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-skipped',
      inputs: [manifestPath], outputs: [existingManifest.verdict], outcome: 'skipped',
      detail: 'Evidence freeze already filed; readiness verdict stands: ' + existingManifest.verdict + '.'
    });
    return { verdict: existingManifest.verdict, problems: existingManifest.problems, manifest: existingManifest };
  }

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-started',
    inputs: ['collection-record.json'], outputs: [], outcome: 'ok',
    detail: 'Freezing the collected evidence as ' + context.evidenceVersion + ' and judging readiness.'
  });

  var collectionRecord = JSON.parse(fs.readFileSync(path.join(context.runDir, 'collection-record.json'), 'utf8'));
  var frozenDir = path.join(context.runDir, 'frozen-evidence');
  fs.mkdirSync(frozenDir, { recursive: true });

  var items = [];
  var sizesByName = {};

  collectionRecord.seedItems.forEach(function (fileName) {
    var sourceRelative = 'collection/seed/' + fileName;
    var frozenAs = 'seed-' + fileName;
    var content = fs.readFileSync(path.join(context.runDir, sourceRelative));
    fs.writeFileSync(path.join(frozenDir, frozenAs), content);
    items.push({ frozenAs: frozenAs, source: sourceRelative, bytes: content.length });
    sizesByName[sourceRelative] = content.length;
  });

  var fetchedTicketIds = null;
  collectionRecord.fetchesPerformed.forEach(function (fetchPerformed) {
    var sourceRelative = fetchPerformed.savedAs;
    var frozenAs = 'fetched-' + path.basename(sourceRelative);
    var content = fs.readFileSync(path.join(context.runDir, sourceRelative));
    fs.writeFileSync(path.join(frozenDir, frozenAs), content);
    items.push({ frozenAs: frozenAs, source: sourceRelative, bytes: content.length });
    sizesByName[sourceRelative] = content.length;
    if (/tickets/.test(fetchPerformed.requestPath)) {
      try {
        var parsed = JSON.parse(content.toString('utf8'));
        if (Array.isArray(parsed)) fetchedTicketIds = parsed.map(function (ticket) { return ticket.id; });
      } catch (err) { /* a non-JSON fetch cannot carry ticket IDs */ }
    }
  });

  var readiness = judgeEvidenceReadiness(collectionRecord, sizesByName, context.originatingRequestId, fetchedTicketIds);

  var manifest = {
    evidenceVersion: context.evidenceVersion,
    frozenAt: new Date().toISOString(),
    items: items,
    verdict: readiness.verdict,
    problems: readiness.problems
  };
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');

  var readinessLines = [
    '# Evidence Readiness Verdict',
    '',
    '- **Evidence version:** ' + context.evidenceVersion,
    '- **Verdict:** ' + readiness.verdict,
    ''
  ];
  if (readiness.problems.length === 0) {
    readinessLines.push('Every collected item is present and non-empty, no planned fetch stands refused, and the originating request is present in the collected material. Drafting may begin — from the frozen evidence only.');
  } else {
    readinessLines.push('Drafting is refused. Problems:');
    readiness.problems.forEach(function (problem) { readinessLines.push('- ' + problem); });
  }
  readinessLines.push('');
  fs.writeFileSync(readinessPath, readinessLines.join('\n'));

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-completed',
    inputs: ['collection-record.json'], outputs: [manifestPath, readinessPath],
    outcome: readiness.verdict,
    detail: 'Evidence frozen (' + items.length + ' items) as ' + context.evidenceVersion + '; readiness: ' + readiness.verdict + (readiness.problems.length ? ' — ' + readiness.problems.join('; ') : '') + '.'
  });

  return { verdict: readiness.verdict, problems: readiness.problems, manifest: manifest };
}

module.exports = {
  judgeEvidenceReadiness: judgeEvidenceReadiness,
  readFrozenEvidenceText: readFrozenEvidenceText,
  runFreezeEvidenceAndJudgeReadinessStage: runFreezeEvidenceAndJudgeReadinessStage
};
