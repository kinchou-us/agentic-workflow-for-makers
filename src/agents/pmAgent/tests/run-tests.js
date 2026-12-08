/*
 * PM agent unit tests — plain node, trust-view harness style:
 * run `node run-tests.js`; it prints one line per test and a
 * summary, and exits non-zero on any failure.
 *
 * Covered here:
 *   - computeGateVerdict (the pass rule, mechanically): a passing
 *     score set, a veto floor failure, a low total, an unanswered
 *     objection, a majority pre-gate mismatch.
 *   - runRightProblemPreGate (the tally, mechanically): three seats
 *     judging mismatch returns majority-mismatch from their
 *     verdicts; the run-002 regression — the same problem in
 *     different words is a match when the slots agree.
 *   - validatePackageAgainstTemplate: a complete package passes; a
 *     package missing a section fails naming that section.
 *   - parkForCustomerConfirmation's decision reading: no file parks,
 *     a free-text "decision" parks, an explicit confirm proceeds, a
 *     decline parks with its reason recorded.
 *   - collectEvidence's refusal path: a plan entry whose trigger
 *     text is absent from the seed evidence is refused and nothing
 *     is fetched.
 *   - freezeEvidenceAndJudgeReadiness's refusal path: a refused
 *     fetch in the collection record makes readiness "insufficient"
 *     and drafting is refused.
 *   - runTraceabilitySpotCheck (the fast lane's light check): traces
 *     that hold pass; a quoted-words mismatch, an unknown artifact,
 *     an unparseable trace, a missing owner, a missing grade, and
 *     an empty requirements table all fail naming the requirement.
 *   - writeGateReport's light report: a fast-lane report states it
 *     is a light check (not a full-gate verdict), names the lane,
 *     the spot-check result, and the package version, carries the
 *     exact "**Verdict: PASS**" line the builder's hand-off check
 *     requires, and satisfies the builder's hand-off validation.
 *   - parkForCustomerConfirmation's request wording: the fast lane
 *     says the light checks pass (no panel scored it); the full
 *     gate keeps the scored-PASS sentence.
 *   - runPmAgent's lane branch (end to end, stub mind): a fast-lane
 *     run skips stages 6–10, writes the light gate report, and
 *     parks at confirmation; a failed spot-check escalates to the
 *     full gate (the pre-gate issues its first seat call).
 *   - the Challenger re-check (P-021): a clean verdict files the
 *     record; an invention in the changes files an objections
 *     verdict naming the kind; a clean re-check needs no answers
 *     call; objections are answered once; the human decision parks
 *     on no file or a free-text decision, proceeds on an explicit
 *     proceed, and records a return-to-discovery with its reason.
 *   - writeGateReport's re-check section: absent without a re-check
 *     record; a clean re-check is named as finding nothing new;
 *     objections name their kind and answer, and the human decision
 *     is recorded.
 *   - runPmAgent's re-check wiring (end to end, stub mind): a
 *     full-gate run issues the re-check after the answers and
 *     before the verdict, and a clean re-check lets it park at
 *     confirmation.
 */
'use strict';

var assert = require('node:assert');
var fs = require('node:fs');
var os = require('node:os');
var path = require('node:path');

var VerdictModule = require('../computeGateVerdict.js');
var PreGate = require('../runRightProblemPreGate.js');
var ChallengerReview = require('../runChallengerReview.js');
var ChallengerRecheck = require('../runChallengerRecheck.js');
var RecheckAnswers = require('../answerChallengerRecheckObjections.js');
var HumanDecision = require('../parkForHumanDecision.js');
var Mind = require('../../shared/mind.js');
var TemplateValidation = require('../validatePackageAgainstTemplate.js');
var Confirmation = require('../parkForCustomerConfirmation.js');
var CollectEvidence = require('../collectEvidence.js');
var FreezeReadiness = require('../freezeEvidenceAndJudgeReadiness.js');
var SpotCheck = require('../runTraceabilitySpotCheck.js');
var GateReport = require('../writeGateReport.js');
var HandoffValidation = require('../../builderAgent/receiveAndValidateHandoff.js');
var RunPmAgent = require('../runPmAgent.js');

var tests = [];
function test(name, runTestBody) { tests.push({ name: name, run: runTestBody }); }

/* A panel record factory for the verdict tests: medians are given
 * directly (the verdict machinery consumes the panel record, it
 * does not recompute medians). */
function panelRecordWithMedians(medians) {
  var total = Object.keys(medians).reduce(function (sum, key) { return sum + medians[key]; }, 0);
  return { medians: medians, total: total };
}

var PASSING_MEDIANS = {
  'Problem clarity': 5,
  'Accuracy & traceability': 4.5,
  'Prioritization logic': 5,
  'Measurable success': 4
};
var THREE_OBJECTIONS = [{ id: 'OBJ-1' }, { id: 'OBJ-2' }, { id: 'OBJ-3' }];
var ALL_ANSWERED = ['OBJ-1', 'OBJ-2', 'OBJ-3'];
var MATCH = { outcome: 'match' };

test('verdict: a passing score set returns PASS with the medians and total carried through', function () {
  var verdict = VerdictModule.computeGateVerdict({
    panelRecord: panelRecordWithMedians(PASSING_MEDIANS),
    pregateRecord: MATCH,
    objections: THREE_OBJECTIONS,
    answeredObjectionIds: ALL_ANSWERED
  });
  assert.strictEqual(verdict.verdict, 'PASS');
  assert.strictEqual(verdict.total, 18.5);
  assert.strictEqual(verdict.medians['Accuracy & traceability'], 4.5);
  assert.deepStrictEqual(verdict.reasons, []);
});

test('verdict: a veto median below 4 is not a PASS and the reason names the floor', function () {
  var medians = Object.assign({}, PASSING_MEDIANS, { 'Accuracy & traceability': 3.5 });
  var verdict = VerdictModule.computeGateVerdict({
    panelRecord: panelRecordWithMedians(medians),
    pregateRecord: MATCH,
    objections: THREE_OBJECTIONS,
    answeredObjectionIds: ALL_ANSWERED
  });
  assert.strictEqual(verdict.verdict, 'REVISE');
  assert.ok(
    verdict.reasons.some(function (reason) { return /Accuracy & traceability.*floor of 4.*3\.5/.test(reason); }),
    'a reason names the Accuracy & traceability veto floor and the median that failed it'
  );
});

test('verdict: a total below 15 returns REVISE naming the total', function () {
  var medians = {
    'Problem clarity': 4,
    'Accuracy & traceability': 4,
    'Prioritization logic': 3,
    'Measurable success': 3
  };
  var verdict = VerdictModule.computeGateVerdict({
    panelRecord: panelRecordWithMedians(medians),
    pregateRecord: MATCH,
    objections: THREE_OBJECTIONS,
    answeredObjectionIds: ALL_ANSWERED
  });
  assert.strictEqual(verdict.verdict, 'REVISE');
  assert.ok(
    verdict.reasons.some(function (reason) { return /total is 14 of 20.*15/.test(reason); }),
    'a reason names the total of 14 and the 15 needed'
  );
});

test('verdict: an unanswered objection id blocks the pass and is named', function () {
  var verdict = VerdictModule.computeGateVerdict({
    panelRecord: panelRecordWithMedians(PASSING_MEDIANS),
    pregateRecord: MATCH,
    objections: THREE_OBJECTIONS,
    answeredObjectionIds: ['OBJ-1', 'OBJ-3']
  });
  assert.notStrictEqual(verdict.verdict, 'PASS');
  assert.deepStrictEqual(verdict.unansweredObjectionIds, ['OBJ-2']);
  assert.ok(
    verdict.reasons.some(function (reason) { return /OBJ-2.*no answer/.test(reason); }),
    'a reason names OBJ-2 as unanswered'
  );
});

test('verdict: a majority pre-gate mismatch returns RETURN TO DISCOVERY', function () {
  var verdict = VerdictModule.computeGateVerdict({
    panelRecord: panelRecordWithMedians(PASSING_MEDIANS),
    pregateRecord: { outcome: 'majority-mismatch' },
    objections: THREE_OBJECTIONS,
    answeredObjectionIds: ALL_ANSWERED
  });
  assert.strictEqual(verdict.verdict, 'RETURN TO DISCOVERY');
  assert.ok(verdict.reasons.length >= 1);
});

/* Pre-gate stage: the tally reads the seats' own slot-by-slot
 * verdicts — never the wording. A run folder is staged with a
 * frozen-evidence manifest, a package, and a filed answer per
 * seat plus the drafting answer; the requests are issued first
 * (so each call has its meta file), then the answers are filed,
 * then the stage runs in 'in-session' mode and reads them back.
 * The stage's prompt files come from the real repo (projectRoot). */
var SEAT_CALL_IDS = ['seat-strategy', 'seat-delivery', 'seat-customer-advocate', 'seat-customer-persona'];

function seatAnswerText(overrides) {
  var fields = {
    pregate_top: 'Marcus Bell cannot defend the revenue numbers he presents',
    pregate_runner_up: 'A neighbouring problem, set aside',
    pregate_top_slots: {
      sufferer: 'Marcus Bell, VP of Revenue Operations',
      moment: 'presenting revenue numbers in executive reviews and being corrected live by the CFO',
      cause: "'revenue' names two different calculations with no agreed, owned definition"
    },
    pregate_package_slots: {
      sufferer: 'Marcus Bell, VP of Revenue Operations',
      moment: 'presenting revenue numbers in executive reviews and being corrected live by the CFO',
      cause: "'revenue' names two different calculations with no agreed, owned definition"
    },
    pregate_matches_declared: true,
    pregate_match_reason: 'Same on all three slots: sufferer, moment, and cause.',
    scores: {
      'Problem clarity': 5,
      'Accuracy & traceability': 4,
      'Prioritization logic': 5,
      'Measurable success': 4
    },
    reasons: {
      'Problem clarity': 'the problem is stated in one sentence a stranger could repeat',
      'Accuracy & traceability': 'every figure traces to a frozen source',
      'Prioritization logic': 'the order follows the customer\u2019s own order',
      'Measurable success': 'each measure has a current value and a target'
    },
    citations: ['the standard: the pre-gate judges sameness slot by slot']
  };
  Object.keys(overrides || {}).forEach(function (key) { fields[key] = overrides[key]; });
  return 'My reading of the package, in the open.\n\n```json\n' + JSON.stringify(fields, null, 2) + '\n```\n';
}

function stagePreGateRunDir(scratchDir, declaredProblem, seatAnswers) {
  var runDir = path.join(scratchDir, 'run');
  fs.mkdirSync(path.join(runDir, 'frozen-evidence'), { recursive: true });
  fs.mkdirSync(path.join(runDir, 'mind-calls'), { recursive: true });
  fs.writeFileSync(path.join(runDir, 'frozen-evidence', 'evidence-manifest.json'), JSON.stringify({
    items: [{ frozenAs: 'evidence-1.md', source: 'test seed' }]
  }, null, 2) + '\n');
  fs.writeFileSync(path.join(runDir, 'frozen-evidence', 'evidence-1.md'),
    'Marcus Bell is corrected live by the CFO while presenting revenue.\n');
  fs.writeFileSync(path.join(runDir, 'customer-intent-package.md'),
    '# Customer Intent Package — Test Fixture\n\n## 1. Problem\n\n' + declaredProblem + '\n');
  Mind.writeRequest(runDir, 'drafting', 'Draft the package.', 'freeform');
  fs.writeFileSync(path.join(runDir, 'mind-calls', 'drafting.response.md'),
    '```json\n' + JSON.stringify({ artifact: 'customer-intent-package', declared_problem: declaredProblem }, null, 2) + '\n```\n');
  SEAT_CALL_IDS.forEach(function (callId, i) {
    Mind.writeRequest(runDir, callId, 'Judge the package.', 'seat-scores');
    fs.writeFileSync(path.join(runDir, 'mind-calls', callId + '.response.md'), seatAnswers[i]);
  });
  return runDir;
}

test('pre-gate: three seats judging mismatch returns majority-mismatch from their verdicts, not from wording', function () {
  withScratchFolder(function (scratchDir) {
    var declaredProblem = 'Marcus Bell presents revenue numbers and is corrected live by the CFO.';
    var differingCause = {
      sufferer: 'Marcus Bell, VP of Revenue Operations',
      moment: 'presenting revenue numbers in executive reviews and being corrected live by the CFO',
      cause: 'the dashboard renders stale tiles after deploys'
    };
    var mismatchAnswer = seatAnswerText({
      pregate_top: 'Marcus Bell cannot defend the revenue numbers he presents',
      pregate_top_slots: differingCause,
      pregate_matches_declared: false,
      pregate_match_reason: 'Cause differs: the package names rival definitions, I name stale tiles.'
    });
    var runDir = stagePreGateRunDir(scratchDir, declaredProblem, [
      mismatchAnswer, mismatchAnswer, mismatchAnswer, seatAnswerText({})
    ]);
    var record = PreGate.runRightProblemPreGateStage({
      runDir: runDir,
      projectRoot: projectRoot,
      mindMode: 'in-session',
      stubFixtureDir: ''
    });
    assert.strictEqual(record.outcome, 'majority-mismatch');
    assert.strictEqual(record.mismatchedSeatCount, 3);
    assert.strictEqual(record.perSeat[0].matchesDeclaredProblem, false);
    assert.ok(/Cause differs/.test(record.perSeat[0].pregateMatchReason),
      'the record carries the seat\u2019s slot reason');
  });
});

test('pre-gate regression (run-002): the same problem in different words is a match when the slots agree', function () {
  withScratchFolder(function (scratchDir) {
    var declaredProblem = "Marcus Bell, VP of Revenue Operations, presents revenue numbers in executive reviews and is corrected live by the CFO because 'revenue' names two different calculations in the warehouse with no agreed, owned definition.";
    var seatTop = "Marcus Bell, VP of Revenue Operations, is corrected live by the CFO while presenting revenue in executive reviews because 'revenue' names two different calculations (gross bookings vs recognized revenue) with no agreed, owned definition.";
    var agreeingSlots = {
      sufferer: 'Marcus Bell, VP of Revenue Operations',
      moment: 'presenting revenue numbers in executive reviews and being corrected live by the CFO',
      cause: "'revenue' names two different calculations (gross bookings vs recognized revenue) with no agreed, owned definition"
    };
    var seatAnswers = SEAT_CALL_IDS.map(function () {
      return seatAnswerText({
        pregate_top: seatTop,
        pregate_top_slots: agreeingSlots,
        pregate_package_slots: agreeingSlots,
        pregate_matches_declared: true,
        pregate_match_reason: 'Same on all three slots: sufferer, moment, and cause — however differently worded.'
      });
    });
    var runDir = stagePreGateRunDir(scratchDir, declaredProblem, seatAnswers);
    var record = PreGate.runRightProblemPreGateStage({
      runDir: runDir,
      projectRoot: projectRoot,
      mindMode: 'in-session',
      stubFixtureDir: ''
    });
    assert.strictEqual(record.outcome, 'match');
    assert.strictEqual(record.mismatchedSeatCount, 0);
    assert.strictEqual(record.perSeat[0].matchesDeclaredProblem, true);
    assert.strictEqual(record.declaredProblem, declaredProblem);
  });
});

/* Template validation: the real template from the repo, and a
 * package built from it. */
var projectRoot = path.resolve(__dirname, '..', '..', '..', '..');
var templateText = fs.readFileSync(path.join(projectRoot, 'templates', 'customer-intent-package-template.md'), 'utf8');

function packageTextFromTemplate(mutate) {
  var text = templateText.replace(/^# .*$/m, '# Customer Intent Package — Test Fixture');
  return mutate ? mutate(text) : text;
}

test('template validation: a package carrying every template section passes', function () {
  var result = TemplateValidation.validatePackageTextAgainstTemplate(packageTextFromTemplate(null), templateText);
  assert.strictEqual(result.passed, true, 'missing: ' + result.missingSections.join('; '));
  assert.deepStrictEqual(result.missingSections, []);
});

test('template validation: a package missing a section fails naming that section', function () {
  var withoutRequirements = packageTextFromTemplate(function (text) {
    return text.replace(/## 4\. Requirements[\s\S]*?(?=## 5\.)/, '');
  });
  var result = TemplateValidation.validatePackageTextAgainstTemplate(withoutRequirements, templateText);
  assert.strictEqual(result.passed, false);
  assert.ok(
    result.missingSections.some(function (missing) { return /Section 4.*Requirements/.test(missing); }),
    'the failure names Section 4 (Requirements)'
  );
});

/* Confirmation decision reading, against real files in a scratch
 * folder. */
function withScratchFolder(runBody) {
  var scratchDir = fs.mkdtempSync(path.join(os.tmpdir(), 'confirmation-test-'));
  try { runBody(scratchDir); } finally { fs.rmSync(scratchDir, { recursive: true, force: true }); }
}

/* Async variant of withScratchFolder, for stages that perform
 * (or refuse) fetches and so return promises. */
async function withScratchFolderAsync(runBody) {
  var scratchDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-agent-test-'));
  try { await runBody(scratchDir); } finally { fs.rmSync(scratchDir, { recursive: true, force: true }); }
}

/* Reads a run folder's run-log.jsonl back as parsed events. */
function readRunLogEvents(runDir) {
  var logPath = path.join(runDir, 'run-log.jsonl');
  if (!fs.existsSync(logPath)) return [];
  return fs.readFileSync(logPath, 'utf8').split('\n').filter(function (line) { return line.trim().length > 0; })
    .map(function (line) { return JSON.parse(line); });
}

test('confirmation: no decision file leaves the run parked', function () {
  withScratchFolder(function (scratchDir) {
    var decision = Confirmation.readConfirmationDecision(path.join(scratchDir, 'confirmation-decision.json'));
    assert.strictEqual(decision.state, 'parked');
  });
});

test('confirmation: a free-text decision ("looks ok") leaves the run parked', function () {
  withScratchFolder(function (scratchDir) {
    var decisionPath = path.join(scratchDir, 'confirmation-decision.json');
    fs.writeFileSync(decisionPath, JSON.stringify({ decision: 'looks ok' }));
    var decision = Confirmation.readConfirmationDecision(decisionPath);
    assert.strictEqual(decision.state, 'parked');
  });
});

test('confirmation: an explicit confirm proceeds', function () {
  withScratchFolder(function (scratchDir) {
    var decisionPath = path.join(scratchDir, 'confirmation-decision.json');
    fs.writeFileSync(decisionPath, JSON.stringify({ decision: 'confirm' }));
    var decision = Confirmation.readConfirmationDecision(decisionPath);
    assert.strictEqual(decision.state, 'confirmed');
  });
});

test('confirmation: a decline parks the run with its reason recorded', function () {
  withScratchFolder(function (scratchDir) {
    var decisionPath = path.join(scratchDir, 'confirmation-decision.json');
    fs.writeFileSync(decisionPath, JSON.stringify({ decision: 'decline', reason: 'The board-pack ask is not in this package.' }));
    var decision = Confirmation.readConfirmationDecision(decisionPath);
    assert.strictEqual(decision.state, 'declined');
    assert.strictEqual(decision.reason, 'The board-pack ask is not in this package.');
  });
});

/* Collection refusal: the seed evidence nowhere names the trigger
 * text the plan entry claims, so the fetch must be refused — and
 * nothing may be fetched. The mock base URL points at a port where
 * nothing listens, so any fetch the stage attempted anyway would
 * fail the test by rejecting. */
test('collection: a plan entry whose trigger text is absent from the seed is refused and nothing is fetched', async function () {
  await withScratchFolderAsync(async function (scratchDir) {
    var useCaseDir = path.join(scratchDir, 'use-case');
    var runDir = path.join(scratchDir, 'run');
    fs.mkdirSync(useCaseDir, { recursive: true });
    fs.mkdirSync(runDir, { recursive: true });
    fs.writeFileSync(path.join(useCaseDir, 'request-notes.md'),
      'The customer asks for one agreed revenue number on the dashboard.\n');
    fs.writeFileSync(path.join(useCaseDir, 'collection-plan.json'), JSON.stringify({
      fetches: [{
        requestPath: '/jira/tickets',
        reason: 'The request tracker holds the filed requests.',
        triggeredByFile: 'request-notes.md',
        triggeredByText: 'the ticket stream'
      }]
    }, null, 2) + '\n');

    var record = await CollectEvidence.runCollectEvidenceStage({
      runDir: runDir,
      useCaseDir: useCaseDir,
      seedFileNames: ['request-notes.md'],
      mockBaseUrl: 'http://127.0.0.1:1'
    });

    assert.deepStrictEqual(record.fetchesPerformed, []);
    assert.strictEqual(record.fetchesRefused.length, 1);
    assert.strictEqual(record.fetchesRefused[0].requestPath, '/jira/tickets');
    assert.ok(/the ticket stream/.test(record.fetchesRefused[0].problem),
      'the refusal names the trigger text that was not found');
    assert.deepStrictEqual(fs.readdirSync(path.join(runDir, 'collection', 'fetched')), [],
      'no fetched copy was written');
    var refusalEvents = readRunLogEvents(runDir).filter(function (event) {
      return event.stage === 'collectEvidence' && event.event === 'fetch-refused';
    });
    assert.strictEqual(refusalEvents.length, 1);
    assert.strictEqual(refusalEvents[0].outcome, 'failed');
    assert.strictEqual(readRunLogEvents(runDir).filter(function (event) {
      return event.event === 'fetch-performed';
    }).length, 0, 'the run log shows no performed fetch');
  });
});

/* Freeze readiness refusal: a planned fetch stands refused in the
 * collection record, so its material is missing — the readiness
 * verdict must be "insufficient" and drafting must be refused. */
test('freeze readiness: a refused fetch in the collection record blocks drafting', function () {
  withScratchFolder(function (scratchDir) {
    var seedDir = path.join(scratchDir, 'collection', 'seed');
    fs.mkdirSync(seedDir, { recursive: true });
    fs.writeFileSync(path.join(seedDir, 'request-notes.md'),
      'The customer asks for one agreed revenue number on the dashboard.\n');
    fs.writeFileSync(path.join(scratchDir, 'collection-record.json'), JSON.stringify({
      seedItems: ['request-notes.md'],
      fetchesPerformed: [],
      fetchesRefused: [{
        requestPath: '/jira/tickets',
        problem: 'trigger text "the ticket stream" does not appear in request-notes.md'
      }]
    }, null, 2) + '\n');

    var result = FreezeReadiness.runFreezeEvidenceAndJudgeReadinessStage({
      runDir: scratchDir,
      evidenceVersion: 'test-freeze-v1',
      originatingRequestId: 'REQ-0001'
    });

    assert.strictEqual(result.verdict, 'insufficient');
    assert.strictEqual(result.manifest.verdict, 'insufficient');
    assert.ok(
      result.problems.some(function (problem) { return /\/jira\/tickets/.test(problem); }),
      'a problem names the refused fetch whose material is missing'
    );
    var readinessText = fs.readFileSync(path.join(scratchDir, 'evidence-readiness.md'), 'utf8');
    assert.ok(/Drafting is refused/.test(readinessText), 'the readiness file states that drafting is refused');
    var completedEvents = readRunLogEvents(scratchDir).filter(function (event) {
      return event.stage === 'freezeEvidenceAndJudgeReadiness' && event.event === 'stage-completed';
    });
    assert.strictEqual(completedEvents.length, 1);
    assert.strictEqual(completedEvents[0].outcome, 'insufficient');
  });
});

/* ---------- traceability spot-check ---------- */

/* A minimal package carrying only a section 4 requirements table,
 * plus the frozen-evidence fixture it traces to. */
function packageWithRequirementsTable(rowsText) {
  return [
    '# Customer Intent Package — Test Fixture',
    '',
    '## 1. Problem declaration',
    '',
    'Alicia Gomez needs a one-off CSV for the board prep.',
    '',
    '## 4. Requirements',
    '',
    '| ID | Requirement (pain / need, not solution) | Trace: person + artifact + words | Grade: direct / inferred | Cost-if-wrong: expensive-irreversible / cheap-reversible | Named accountable owner (business side) |',
    '|----|------------------------------------------|----------------------------------|---------------------------|----------------------------------------------------------|------------------------------------------|',
    rowsText,
    ''
  ].join('\n');
}

var HOLDING_ROW = '| R1 | October recognized revenue grouped by region in a CSV file | Alicia Gomez, Artifact 1 — "One-time ask: a CSV of October recognized revenue by region for the board prep." | direct | cheap-reversible | Alicia Gomez |';

function frozenEvidenceFixture(scratchDir, artifactTexts) {
  var frozenDir = path.join(scratchDir, 'frozen-evidence');
  fs.mkdirSync(frozenDir, { recursive: true });
  var items = [];
  Object.keys(artifactTexts).forEach(function (num) {
    var fileName = 'evidence-' + num + '.md';
    fs.writeFileSync(path.join(frozenDir, fileName),
      '# Customer Evidence — Artifact ' + num + '\n\n' + artifactTexts[num] + '\n');
    items.push({ frozenAs: fileName, source: 'test seed' });
  });
  return { frozenDir: frozenDir, items: items };
}

var ARTIFACT_ONE_TEXT = 'Alicia Gomez, Revenue Operations Manager. One-time ask: a CSV of October recognized revenue by region for the board prep. I will check the file against the dashboard before anything from it goes into the board pack.';

test('spot-check: traces that hold against the frozen evidence pass', function () {
  withScratchFolder(function (scratchDir) {
    var frozen = frozenEvidenceFixture(scratchDir, { 1: ARTIFACT_ONE_TEXT });
    var result = SpotCheck.checkTraceabilitySpotCheck(
      packageWithRequirementsTable(HOLDING_ROW), frozen.frozenDir, frozen.items);
    assert.strictEqual(result.outcome, 'pass');
    assert.strictEqual(result.checks.length, 1);
    assert.strictEqual(result.checks[0].requirementId, 'R1');
    assert.strictEqual(result.checks[0].passed, true);
    assert.deepStrictEqual(result.failedRequirementIds, []);
  });
});

test('spot-check: a quote whose edge punctuation differs from the evidence still holds (run-004 R3)', function () {
  withScratchFolder(function (scratchDir) {
    /* The trace quotes the sentence ending in a period; the
     * evidence carries the same words with an em-dash and the
     * sentence running on. The words are there — the edge
     * punctuation is not the claim. */
    var frozen = frozenEvidenceFixture(scratchDir, {
      3: 'Alicia Gomez, Revenue Operations Manager. The board pack figures themselves still go through the data team\'s yes/no check before the freeze — that is a separate request and this export does not change it.'
    });
    var row = '| R3 | The board pack figures are still checked by the data team before the freeze | Alicia Gomez, Artifact 3 — "The board pack figures themselves still go through the data team\'s yes/no check before the freeze." | direct | cheap-reversible | Alicia Gomez |';
    var result = SpotCheck.checkTraceabilitySpotCheck(
      packageWithRequirementsTable(row), frozen.frozenDir, frozen.items);
    assert.strictEqual(result.outcome, 'pass');
    assert.strictEqual(result.checks[0].passed, true);
  });
});

test('spot-check: quoted words the cited artifact does not say fail, naming the requirement', function () {
  withScratchFolder(function (scratchDir) {
    var frozen = frozenEvidenceFixture(scratchDir, { 1: ARTIFACT_ONE_TEXT });
    var wrongWordsRow = '| R1 | October recognized revenue grouped by region in a CSV file | Alicia Gomez, Artifact 1 — "The board wants a brand-new regional dashboard by Friday." | direct | cheap-reversible | Alicia Gomez |';
    var result = SpotCheck.checkTraceabilitySpotCheck(
      packageWithRequirementsTable(wrongWordsRow), frozen.frozenDir, frozen.items);
    assert.strictEqual(result.outcome, 'fail');
    assert.deepStrictEqual(result.failedRequirementIds, ['R1']);
    assert.ok(
      result.checks[0].problems.some(function (problem) { return /Artifact 1 does not say/.test(problem); }),
      'the failure names Artifact 1 and the words it does not say');
  });
});

test('spot-check: a trace naming an artifact that is not in the frozen evidence fails', function () {
  withScratchFolder(function (scratchDir) {
    var frozen = frozenEvidenceFixture(scratchDir, { 1: ARTIFACT_ONE_TEXT });
    var unknownArtifactRow = '| R1 | October recognized revenue grouped by region in a CSV file | Alicia Gomez, Artifact 9 — "One-time ask: a CSV of October recognized revenue by region for the board prep." | direct | cheap-reversible | Alicia Gomez |';
    var result = SpotCheck.checkTraceabilitySpotCheck(
      packageWithRequirementsTable(unknownArtifactRow), frozen.frozenDir, frozen.items);
    assert.strictEqual(result.outcome, 'fail');
    assert.deepStrictEqual(result.failedRequirementIds, ['R1']);
    assert.ok(
      result.checks[0].problems.some(function (problem) { return /Artifact 9.*not in the frozen evidence/.test(problem); }),
      'the failure names the missing artifact');
  });
});

test('spot-check: a trace with no quoted words cannot be followed and fails', function () {
  withScratchFolder(function (scratchDir) {
    var frozen = frozenEvidenceFixture(scratchDir, { 1: ARTIFACT_ONE_TEXT });
    var noQuoteRow = '| R1 | October recognized revenue grouped by region in a CSV file | Alicia Gomez, Artifact 1 — the board prep needs it | direct | cheap-reversible | Alicia Gomez |';
    var result = SpotCheck.checkTraceabilitySpotCheck(
      packageWithRequirementsTable(noQuoteRow), frozen.frozenDir, frozen.items);
    assert.strictEqual(result.outcome, 'fail');
    assert.ok(
      result.checks[0].problems.some(function (problem) { return /cannot be followed/.test(problem); }),
      'the failure says the trace cannot be followed');
  });
});

test('spot-check: a requirement with no named owner fails', function () {
  withScratchFolder(function (scratchDir) {
    var frozen = frozenEvidenceFixture(scratchDir, { 1: ARTIFACT_ONE_TEXT });
    var noOwnerRow = '| R1 | October recognized revenue grouped by region in a CSV file | Alicia Gomez, Artifact 1 — "One-time ask: a CSV of October recognized revenue by region for the board prep." | direct | cheap-reversible |  |';
    var result = SpotCheck.checkTraceabilitySpotCheck(
      packageWithRequirementsTable(noOwnerRow), frozen.frozenDir, frozen.items);
    assert.strictEqual(result.outcome, 'fail');
    assert.ok(
      result.checks[0].problems.some(function (problem) { return /no accountable owner/.test(problem); }),
      'the failure names the missing owner');
  });
});

test('spot-check: a requirement with no grade fails', function () {
  withScratchFolder(function (scratchDir) {
    var frozen = frozenEvidenceFixture(scratchDir, { 1: ARTIFACT_ONE_TEXT });
    var noGradeRow = '| R1 | October recognized revenue grouped by region in a CSV file | Alicia Gomez, Artifact 1 — "One-time ask: a CSV of October recognized revenue by region for the board prep." |  | cheap-reversible | Alicia Gomez |';
    var result = SpotCheck.checkTraceabilitySpotCheck(
      packageWithRequirementsTable(noGradeRow), frozen.frozenDir, frozen.items);
    assert.strictEqual(result.outcome, 'fail');
    assert.ok(
      result.checks[0].problems.some(function (problem) { return /no grade/.test(problem); }),
      'the failure names the missing grade');
  });
});

test('spot-check: a section 4 with no requirement rows fails (nothing was checked)', function () {
  withScratchFolder(function (scratchDir) {
    var frozen = frozenEvidenceFixture(scratchDir, { 1: ARTIFACT_ONE_TEXT });
    var result = SpotCheck.checkTraceabilitySpotCheck(
      packageWithRequirementsTable(''), frozen.frozenDir, frozen.items);
    assert.strictEqual(result.outcome, 'fail');
    assert.strictEqual(result.checks.length, 0);
    assert.ok(
      (result.problems || []).some(function (problem) { return /no must-solve requirements were found/.test(problem); }),
      'the failure says nothing was checked');
  });
});

test('spot-check: a package with no section 4 fails', function () {
  withScratchFolder(function (scratchDir) {
    var frozen = frozenEvidenceFixture(scratchDir, { 1: ARTIFACT_ONE_TEXT });
    var result = SpotCheck.checkTraceabilitySpotCheck(
      '# Customer Intent Package — Test Fixture\n\n## 1. Problem declaration\n\nAlicia Gomez needs a one-off CSV.\n',
      frozen.frozenDir, frozen.items);
    assert.strictEqual(result.outcome, 'fail');
    assert.ok(
      (result.problems || []).some(function (problem) { return /no section 4/.test(problem); }),
      'the failure names the missing section 4');
  });
});

test('spot-check stage: writes the record and the plain-words file, and skips idempotently on a second run', function () {
  withScratchFolder(function (scratchDir) {
    var runDir = path.join(scratchDir, 'run');
    fs.mkdirSync(runDir, { recursive: true });
    var frozen = frozenEvidenceFixture(runDir, { 1: ARTIFACT_ONE_TEXT });
    fs.writeFileSync(path.join(runDir, 'frozen-evidence', 'evidence-manifest.json'), JSON.stringify({
      evidenceVersion: 'test-v1', items: frozen.items
    }, null, 2) + '\n');
    fs.writeFileSync(path.join(runDir, 'customer-intent-package.md'), packageWithRequirementsTable(HOLDING_ROW));

    var first = SpotCheck.runTraceabilitySpotCheckStage({ runDir: runDir });
    assert.strictEqual(first.outcome, 'pass');
    assert.ok(fs.existsSync(path.join(runDir, 'traceability-spot-check.json')), 'the JSON record is filed');
    var recordText = fs.readFileSync(path.join(runDir, 'traceability-spot-check.md'), 'utf8');
    assert.ok(/Result: PASS/.test(recordText), 'the plain-words record states the pass');
    assert.ok(/R1.*trace holds/.test(recordText), 'the record names R1 and its holding trace');

    var second = SpotCheck.runTraceabilitySpotCheckStage({ runDir: runDir });
    assert.strictEqual(second.outcome, 'pass');
    var skippedEvents = readRunLogEvents(runDir).filter(function (event) {
      return event.stage === 'runTraceabilitySpotCheck' && event.event === 'stage-skipped';
    });
    assert.strictEqual(skippedEvents.length, 1, 'the second run skips on the filed record');
  });
});

/* ---------- light gate report ---------- */

function lightReportRecords(spotCheckOutcome) {
  return {
    standardVersion: 'IntentGate Standard v1.2',
    evidenceVersion: 'test-v1',
    packageVersion: 1,
    intakeClassification: { lane: 'fast-lane', triggersFound: [], unsureAnswers: [] },
    originatingRequestId: 'REQ-TEST-1',
    spotCheck: {
      outcome: spotCheckOutcome,
      checks: [{
        requirementId: 'R1',
        requirement: 'October recognized revenue grouped by region in a CSV file',
        trace: 'Alicia Gomez, Artifact 1 — "One-time ask: a CSV of October recognized revenue by region for the board prep."',
        grade: 'direct',
        owner: 'Alicia Gomez',
        passed: spotCheckOutcome === 'pass',
        problems: spotCheckOutcome === 'pass' ? [] : ['Artifact 1 does not say the words the trace quotes']
      }],
      failedRequirementIds: spotCheckOutcome === 'pass' ? [] : ['R1']
    },
    confirmationState: 'awaiting the customer\'s explicit decision (parked)',
    confirmationReason: null
  };
}

test('light report: states it is a fast-lane light check, names the lane, the spot-check, and the package version', function () {
  var text = GateReport.renderLightGateReport(lightReportRecords('pass'));
  assert.ok(/^# Gate Report — Fast Lane \(Light Checks\)/m.test(text), 'the title names the fast lane');
  assert.ok(/not a full-gate verdict/.test(text), 'the report states it is not a full-gate verdict');
  assert.ok(/No pre-gate, no scoring panel, and no Challenger ran/.test(text), 'the report names what did not run');
  assert.ok(/Lane:\*\* Fast lane/.test(text), 'the report names the lane');
  assert.ok(/Traceability spot-check[\s\S]*PASS — 1 of 1/.test(text), 'the report names the spot-check result');
  assert.ok(/Package:\*\* customer intent package v1/.test(text), 'the report names the package version');
  assert.ok(/Originating request:\*\* REQ-TEST-1/.test(text), 'the report names the originating request');
});

test('light report: carries the exact "**Verdict: PASS**" line the builder hand-off check requires', function () {
  var text = GateReport.renderLightGateReport(lightReportRecords('pass'));
  assert.ok(/^\*\*Verdict: PASS\*\*$/m.test(text), 'the exact verdict line is present on its own line');
  var handoff = HandoffValidation.validateHandoffContents(
    ['customer-intent-package.md', 'gate-report.md'], text);
  assert.strictEqual(handoff.valid, true, 'the builder accepts the light report as a hand-off: ' + handoff.problems.join('; '));
});

test('light report: the verdict prose qualifies the pass as the fast lane\'s rule, not the full gate\'s', function () {
  var text = GateReport.renderLightGateReport(lightReportRecords('pass'));
  assert.ok(/This is a fast-lane pass, not a full-gate verdict/.test(text),
    'the verdict section qualifies the pass');
  assert.ok(/no panel scored this package/.test(text), 'the verdict section says no panel scored it');
});

/* ---------- confirmation request wording ---------- */

test('confirmation request: the fast lane says the light checks pass and no panel scored it', function () {
  var text = Confirmation.renderConfirmationRequest('Alicia Gomez', 'The customer problem, restated.', 'fast-lane');
  assert.ok(/The light checks pass/.test(text), 'the fast-lane request names the light checks');
  assert.ok(/No panel scored this package/.test(text), 'the fast-lane request says no panel scored it');
  assert.ok(!/scored this package PASS/.test(text), 'the fast-lane request does not claim a scored PASS');
});

test('confirmation request: the full gate keeps the scored-PASS sentence', function () {
  var text = Confirmation.renderConfirmationRequest('Marcus Bell', 'The customer problem, restated.');
  assert.ok(/The gate has scored this package PASS/.test(text), 'the default request keeps the scored-PASS sentence');
});

test('confirmation request replaces prefilled approval and invented verbatim text with a pending decision', function () {
  withScratchFolder(function (runDir) {
    var packageText = [
      '## 9. Customer confirmation view',
      '- **Problem restated in the customer’s own words:** The dashboard is unreliable.',
      '- **Priority list, in plain language:**',
      '  1. Agree on revenue definitions.',
      '  2. Show metric health.',
      '- **Divergence notes and labeled inferences (from §8):**',
      '  - Engineering ownership needs confirmation.',
      '- **Behavioral sentence, recorded verbatim:** "I already approved this package."',
      '- **Customer answer:** confirm'
    ].join('\n');
    fs.writeFileSync(path.join(runDir, 'customer-intent-package.md'), packageText);
    var requestPath = path.join(runDir, 'confirmation-request.md');
    fs.writeFileSync(requestPath, packageText);
    var context = { runDir: runDir, confirmingCustomerName: 'Marcus Bell' };
    assert.strictEqual(Confirmation.runParkForCustomerConfirmationStage(context).state, 'parked');
    var request = fs.readFileSync(requestPath, 'utf8');
    assert.match(request, /Customer decision: Pending/);
    assert.match(request, /The dashboard is unreliable/);
    assert.match(request, /Agree on revenue definitions/);
    assert.match(request, /Show metric health/);
    assert.match(request, /Engineering ownership needs confirmation/);
    assert.doesNotMatch(request, /Customer answer|recorded verbatim|I already approved/);
    assert.strictEqual(fs.existsSync(path.join(runDir, 'confirmation-record.json')), false);
    assert.strictEqual(fs.existsSync(path.join(runDir, 'handoff')), false);
    fs.writeFileSync(path.join(runDir, 'confirmation-decision.json'), '{"decision":"confirm"}');
    assert.strictEqual(Confirmation.runParkForCustomerConfirmationStage(context).state, 'confirmed');
  });
});

test('confirmation request preserves the original Meridian summary headings', function () {
  var root = path.resolve(__dirname, '..', '..', '..', '..');
  var draft = fs.readFileSync(path.join(root, 'src/agents/tests/stub-fixtures/drafting.response.md'), 'utf8');
  var view = Confirmation.extractCustomerConfirmationView(draft);
  assert.match(view, /You present numbers you cannot verify/);
  assert.match(view, /before Friday's 9:00 AM freeze/);
  assert.match(view, /per-rep leaderboard/);
  assert.match(view, /are the same signal/);
  assert.doesNotMatch(view, /The behavioral sentence|Customer answer|recorded verbatim/i);
});

/* ---------- runner lane branch (end to end, stub mind) ---------- */

/* A minimal fast-lane use case, built in a scratch folder: one seed
 * artifact, a fast-lane intake (no triggers, nothing unsure), an
 * empty fetch plan (seed only — no mock server needed). */
function fastLaneUseCaseDir(scratchDir) {
  var useCaseDir = path.join(scratchDir, 'use-case');
  fs.mkdirSync(useCaseDir, { recursive: true });
  fs.writeFileSync(path.join(useCaseDir, 'use-case.json'), JSON.stringify({
    name: 'test-fast-lane-export',
    confirmingCustomerName: 'Alicia Gomez',
    seedFiles: ['seed-request.md']
  }, null, 2) + '\n');
  fs.writeFileSync(path.join(useCaseDir, 'intake-answers.json'), JSON.stringify({
    answers: {
      whoElseUsesIt: 'just-me',
      ifWrongForADay: 'nothing-much',
      anythingElseFeedsOffIt: 'nothing',
      oneTimeOrOngoing: 'one-time',
      changesDefinitionOrCalculation: 'same-numbers-new-view'
    },
    originatingRequestId: 'REQ-TEST-1',
    originatingRequestSummary: 'One-off CSV export of October recognized revenue by region',
    requesterName: 'Alicia Gomez'
  }, null, 2) + '\n');
  fs.writeFileSync(path.join(useCaseDir, 'collection-plan.json'), JSON.stringify({ fetches: [] }, null, 2) + '\n');
  fs.writeFileSync(path.join(useCaseDir, 'seed-request.md'),
    '# Customer Evidence — Artifact 1: The Request\n\n' + ARTIFACT_ONE_TEXT + '\n');
  return useCaseDir;
}

/* A stub drafting fixture: a complete 9-section package whose
 * section 4 trace quotes the seed artifact (so the spot-check
 * holds), or — when `badTrace` is true — quotes words the artifact
 * never says (so the spot-check fails and the run escalates). */
function draftingFixtureText(badTrace) {
  var trace = badTrace
    ? 'Alicia Gomez, Artifact 1 — "The board wants a brand-new regional dashboard by Friday."'
    : 'Alicia Gomez, Artifact 1 — "One-time ask: a CSV of October recognized revenue by region for the board prep."';
  var packageText = [
    '# Customer Intent Package — One-Off Export (v1)',
    '',
    '*Drafted from frozen evidence set v1 only.*',
    '',
    '## 1. Problem declaration',
    '',
    '- **Named sufferer:** Alicia Gomez, Revenue Operations Manager.',
    '- **Painful moment:** Assembling the November board prep and needing October recognized revenue by region in a CSV file.',
    '- **Cost of leaving it unsolved:** She must group the numbers by hand — slow, error-prone work on figures the board will see.',
    '',
    '## 2. Priorities',
    '',
    'Must-solve, in the customer\'s own order:',
    '',
    '1. **The CSV itself** — October recognized revenue by region, one file, correct against the dashboard.',
    '2. **Alicia\'s check** — she checks the file against the dashboard before anything from it goes into the board pack.',
    '',
    '## 3. Constraints',
    '',
    '- One-time: a single file for the November board prep, not a recurring report.',
    '- Same numbers: recognized revenue as closed; no new calculation, no definition change.',
    '',
    '## 4. Requirements',
    '',
    '| ID | Requirement (pain / need, not solution) | Trace: person + artifact + words | Grade: direct / inferred | Cost-if-wrong: expensive-irreversible / cheap-reversible | Named accountable owner (business side) |',
    '|----|------------------------------------------|----------------------------------|---------------------------|----------------------------------------------------------|------------------------------------------|',
    '| R1 | October recognized revenue grouped by region in a CSV file | ' + trace + ' | direct | cheap-reversible | Alicia Gomez |',
    '',
    '## 5. Value statement',
    '',
    'Alicia gets the board prep assembled without grouping numbers by hand.',
    '',
    '## 6. Measurable success',
    '',
    '| Metric | Baseline | Target | Named telemetry signal |',
    '|--------|----------|--------|--------------------------|',
    '| CSV delivered, figures match the dashboard | unknown — no file exists yet | Every figure matches on Alicia\'s check | Alicia\'s check (a mismatch means a re-run) |',
    '',
    '## 7. Selection record',
    '',
    '- **Kept: the one-off CSV.** Exactly what was asked for.',
    '- **Cut: a recurring report.** The request is one-time.',
    '',
    '## 8. Divergence notes and labeled inferences',
    '',
    '- **Divergence notes:** none.',
    '- **Labeled inferences:** none.',
    '',
    '## 9. Customer confirmation view',
    '',
    '- **Problem restated in the customer\'s own words:** "One-time ask: October recognized revenue by region, as a CSV, for the November board prep."',
    '- **Priority list, in plain language:** the CSV itself; Alicia checks it against the dashboard.',
    '- **Behavioral sentence, recorded verbatim:** "When this ships, I will check the CSV against the dashboard and paste the checked figures into the November board prep."',
    '- **Customer answer:** confirm / confirm-with-changes / reject-back-to-discovery',
    ''
  ].join('\n');
  return packageText + '\n```json\n' + JSON.stringify({
    artifact: 'customer-intent-package',
    package_version: 1,
    declared_problem: 'Alicia Gomez must group October recognized revenue by hand for the board prep.'
  }, null, 2) + '\n```\n';
}

function stubFixtureDirWithDrafting(scratchDir, badTrace) {
  var stubDir = path.join(scratchDir, 'stub-fixtures');
  fs.mkdirSync(stubDir, { recursive: true });
  fs.writeFileSync(path.join(stubDir, 'drafting.response.md'), draftingFixtureText(badTrace));
  return stubDir;
}

test('runner branch: a fast-lane run skips stages 6–10, writes the light gate report, and parks at confirmation', async function () {
  await withScratchFolderAsync(async function (scratchDir) {
    var useCaseDir = fastLaneUseCaseDir(scratchDir);
    var runDir = path.join(scratchDir, 'run');
    var stubDir = stubFixtureDirWithDrafting(scratchDir, false);

    var summary = await RunPmAgent.runPmAgent([
      '--use-case', useCaseDir,
      '--run-dir', runDir,
      '--mind', 'stub',
      '--stub-fixtures', stubDir,
      '--mock-base-url', 'http://127.0.0.1:1'
    ]);

    assert.strictEqual(summary.status, 'PARKED_AT_CONFIRMATION');
    assert.strictEqual(summary.lane, 'fast-lane');
    assert.strictEqual(summary.lightCheck, 'pass');
    assert.strictEqual(fs.existsSync(path.join(runDir, 'traceability-spot-check.json')), true, 'the spot-check record is filed');
    var spotCheck = JSON.parse(fs.readFileSync(path.join(runDir, 'traceability-spot-check.json'), 'utf8'));
    assert.strictEqual(spotCheck.outcome, 'pass');
    var reportText = fs.readFileSync(path.join(runDir, 'gate-report.md'), 'utf8');
    assert.ok(/Gate Report — Fast Lane \(Light Checks\)/.test(reportText), 'the gate report is the light one');
    assert.ok(/^\*\*Verdict: PASS\*\*$/m.test(reportText), 'the light report carries the exact PASS verdict line');
    assert.ok(fs.existsSync(path.join(runDir, 'confirmation-request.md')), 'the run parked with a confirmation request');
    var confirmationText = fs.readFileSync(path.join(runDir, 'confirmation-request.md'), 'utf8');
    assert.ok(/The light checks pass/.test(confirmationText), 'the confirmation request says the light checks pass');
    /* The run log holds the run's calls in one stream: the fast
     * lane makes one call (drafting), and the log carries an event
     * for it with a reference to the request and the response —
     * never the full text — plus the stage. No separate call-log
     * file is written. */
    assert.strictEqual(fs.existsSync(path.join(runDir, 'mind-call-log.json')), false, 'a separate mind-call-log.json was written');
    var callEvents = readRunLogEvents(runDir).filter(function (event) {
      return event.call && event.call.callId === 'drafting';
    });
    assert.ok(callEvents.length >= 2, 'the run log does not hold an issued and an answered event for drafting');
    var draftingAnswered = callEvents.filter(function (event) { return event.event === 'mind-call-answered'; });
    assert.strictEqual(draftingAnswered.length, 1, 'the run log does not hold exactly one answered drafting event');
    assert.strictEqual(draftingAnswered[0].call.status, 'answered');
    assert.ok(draftingAnswered[0].call.request && draftingAnswered[0].call.request.kind === 'artifact', 'the drafting event has no request reference');
    assert.ok(draftingAnswered[0].call.response && draftingAnswered[0].call.response.kind === 'artifact', 'the drafting event has no response reference');
    assert.ok(draftingAnswered[0].call.stage, 'the drafting event has no stage');
    ['pregate-record.json', 'panel-record.json', 'challenger-record.json', 'challenger-answers-record.json', 'gate-verdict.json'].forEach(function (fileName) {
      assert.strictEqual(fs.existsSync(path.join(runDir, fileName)), false, fileName + ' must not exist on the fast lane');
    });
    var seatRequests = fs.readdirSync(path.join(runDir, 'mind-calls')).filter(function (name) {
      return /^seat-.*\.request\.md$/.test(name);
    });
    assert.deepStrictEqual(seatRequests, [], 'no seat call was issued on the fast lane');
    var spotCheckEvents = readRunLogEvents(runDir).filter(function (event) {
      return event.stage === 'runTraceabilitySpotCheck' && event.event === 'stage-completed';
    });
    assert.strictEqual(spotCheckEvents.length, 1, 'the run log records the spot-check completing');
  });
});

test('runner branch: a failed spot-check escalates to the full gate (the pre-gate issues its first seat call)', async function () {
  await withScratchFolderAsync(async function (scratchDir) {
    var useCaseDir = fastLaneUseCaseDir(scratchDir);
    var runDir = path.join(scratchDir, 'run');
    var stubDir = stubFixtureDirWithDrafting(scratchDir, true);

    var summary = await RunPmAgent.runPmAgent([
      '--use-case', useCaseDir,
      '--run-dir', runDir,
      '--mind', 'stub',
      '--stub-fixtures', stubDir,
      '--mock-base-url', 'http://127.0.0.1:1'
    ]);

    assert.strictEqual(summary.status, 'AWAITING_MIND', 'the escalated run parks at the pre-gate seat call');
    assert.strictEqual(summary.stoppedAtStage, 'runRightProblemPreGate');
    var events = readRunLogEvents(runDir);
    var escalatedEvents = events.filter(function (event) {
      return event.stage === 'runPmAgent' && event.event === 'lane-escalated';
    });
    assert.strictEqual(escalatedEvents.length, 1, 'the run log records the lane escalation');
    assert.strictEqual(fs.existsSync(path.join(runDir, 'mind-calls', 'seat-strategy.request.md')), true, 'the full gate started: the first seat call was issued');
    assert.strictEqual(fs.existsSync(path.join(runDir, 'gate-report.md')), false, 'no gate report is written before confirmation is sought');
  });
});

/* ---------- Challenger re-check (P-021) ---------- */

var PROJECT_ROOT = path.resolve(__dirname, '..', '..', '..', '..');

/* A minimal run folder for the re-check stages: frozen evidence,
 * a package, and the drafting run's answers to the first
 * Challenger objections. */
function recheckRunDir(scratchDir, answers) {
  var runDir = path.join(scratchDir, 'run');
  fs.mkdirSync(path.join(runDir, 'frozen-evidence'), { recursive: true });
  fs.writeFileSync(path.join(runDir, 'frozen-evidence', 'evidence-manifest.json'), JSON.stringify({
    evidenceVersion: 'test-v1',
    items: [{ frozenAs: 'evidence-1.md', source: 'test seed' }]
  }, null, 2) + '\n');
  fs.writeFileSync(path.join(runDir, 'frozen-evidence', 'evidence-1.md'),
    'Alicia Gomez, Revenue Operations Manager. One-time ask: a CSV of October recognized revenue by region for the board prep.\n');
  fs.writeFileSync(path.join(runDir, 'customer-intent-package.md'),
    '# Customer Intent Package — Test Fixture (v1)\n\n## 1. Problem declaration\n\nAlicia Gomez must group October recognized revenue by hand for the board prep.\n');
  fs.writeFileSync(path.join(runDir, 'challenger-answers-record.json'), JSON.stringify({
    answers: answers,
    answeredObjectionIds: answers.map(function (answer) { return answer.objection_id; })
  }, null, 2) + '\n');
  return runDir;
}

function recheckStubDir(scratchDir, recheckResponseText, recheckAnswersResponseText) {
  var stubDir = path.join(scratchDir, 'stub-fixtures');
  fs.mkdirSync(stubDir, { recursive: true });
  fs.writeFileSync(path.join(stubDir, 'challenger-recheck.response.md'), recheckResponseText);
  if (recheckAnswersResponseText) {
    fs.writeFileSync(path.join(stubDir, 'challenger-recheck-answers.response.md'), recheckAnswersResponseText);
  }
  return stubDir;
}

var ONE_ACCEPTED_ANSWER = [{
  objection_id: 'OBJ-1',
  disposition: 'accepted',
  response: 'Accepted. The board-pack check is scoped to the four figures with a date attached.'
}];

function cleanRecheckResponseText() {
  return 'No change invents anything.\n\n```json\n' + JSON.stringify({ verdict: 'clean', objections: [] }) + '\n```\n';
}

function objectionsRecheckResponseText() {
  return 'One change invents a meeting.\n\n```json\n' + JSON.stringify({
    verdict: 'objections',
    objections: [{
      id: 'ROBJ-1',
      text: 'The answer to OBJ-1 adds a monthly operating review the evidence never names.',
      basis: 'No review meeting appears anywhere in the frozen evidence.',
      kind: 'invention'
    }]
  }) + '\n```\n';
}

function recheckAnswersResponseText() {
  return 'The invented claim is removed.\n\n```json\n' + JSON.stringify({
    answers: [{
      objection_id: 'ROBJ-1',
      disposition: 'accepted',
      response: 'Accepted. The monthly operating review is removed; the metric is measured by the signal the evidence already names.'
    }]
  }) + '\n```\n';
}

test('re-check: a clean verdict files the record and returns clean', function () {
  withScratchFolder(function (scratchDir) {
    var runDir = recheckRunDir(scratchDir, ONE_ACCEPTED_ANSWER);
    var stubDir = recheckStubDir(scratchDir, cleanRecheckResponseText());
    var result = ChallengerRecheck.runChallengerRecheckStage({
      runDir: runDir, projectRoot: PROJECT_ROOT, mindMode: 'stub', stubFixtureDir: stubDir
    });
    assert.strictEqual(result.outcome, 'filed');
    assert.strictEqual(result.verdict, 'clean');
    var record = JSON.parse(fs.readFileSync(path.join(runDir, 'challenger-recheck-record.json'), 'utf8'));
    assert.strictEqual(record.verdict, 'clean');
    assert.deepStrictEqual(record.objections, []);
    var second = ChallengerRecheck.runChallengerRecheckStage({
      runDir: runDir, projectRoot: PROJECT_ROOT, mindMode: 'stub', stubFixtureDir: stubDir
    });
    assert.strictEqual(second.outcome, 'filed');
    var skippedEvents = readRunLogEvents(runDir).filter(function (event) {
      return event.stage === 'runChallengerRecheck' && event.event === 'stage-skipped';
    });
    assert.strictEqual(skippedEvents.length, 1, 'the second run skips on the filed record');
  });
});

test('re-check: an invention in the changes files an objections verdict naming the kind', function () {
  withScratchFolder(function (scratchDir) {
    var runDir = recheckRunDir(scratchDir, ONE_ACCEPTED_ANSWER);
    var stubDir = recheckStubDir(scratchDir, objectionsRecheckResponseText());
    var result = ChallengerRecheck.runChallengerRecheckStage({
      runDir: runDir, projectRoot: PROJECT_ROOT, mindMode: 'stub', stubFixtureDir: stubDir
    });
    assert.strictEqual(result.outcome, 'filed');
    assert.strictEqual(result.verdict, 'objections');
    assert.strictEqual(result.objections.length, 1);
    assert.strictEqual(result.objections[0].id, 'ROBJ-1');
    assert.strictEqual(result.objections[0].kind, 'invention');
  });
});

test('re-check answers: a clean re-check needs no call and returns not-needed', function () {
  withScratchFolder(function (scratchDir) {
    var runDir = recheckRunDir(scratchDir, ONE_ACCEPTED_ANSWER);
    fs.writeFileSync(path.join(runDir, 'challenger-recheck-record.json'), JSON.stringify({
      verdict: 'clean', objections: []
    }, null, 2) + '\n');
    var result = RecheckAnswers.runAnswerChallengerRecheckObjectionsStage({
      runDir: runDir, projectRoot: PROJECT_ROOT, mindMode: 'stub', stubFixtureDir: null
    });
    assert.strictEqual(result.outcome, 'not-needed');
    assert.strictEqual(fs.existsSync(path.join(runDir, 'mind-calls', 'challenger-recheck-answers.request.md')), false, 'no call was issued');
  });
});

test('re-check answers: objections are answered once and the record is filed', function () {
  withScratchFolder(function (scratchDir) {
    var runDir = recheckRunDir(scratchDir, ONE_ACCEPTED_ANSWER);
    fs.writeFileSync(path.join(runDir, 'challenger-recheck-record.json'), JSON.stringify({
      verdict: 'objections',
      objections: [{
        id: 'ROBJ-1',
        text: 'The answer adds a monthly operating review the evidence never names.',
        basis: 'No review meeting appears in the frozen evidence.',
        kind: 'invention'
      }]
    }, null, 2) + '\n');
    var stubDir = recheckStubDir(scratchDir, cleanRecheckResponseText(), recheckAnswersResponseText());
    var result = RecheckAnswers.runAnswerChallengerRecheckObjectionsStage({
      runDir: runDir, projectRoot: PROJECT_ROOT, mindMode: 'stub', stubFixtureDir: stubDir
    });
    assert.strictEqual(result.outcome, 'answered');
    assert.deepStrictEqual(result.answeredObjectionIds, ['ROBJ-1']);
    var record = JSON.parse(fs.readFileSync(path.join(runDir, 'challenger-recheck-answers-record.json'), 'utf8'));
    assert.strictEqual(record.answers[0].disposition, 'accepted');
  });
});

test('human decision: no file parks, a free-text decision parks, proceed proceeds and is recorded', function () {
  withScratchFolder(function (scratchDir) {
    var runDir = path.join(scratchDir, 'run');
    fs.mkdirSync(runDir, { recursive: true });
    fs.writeFileSync(path.join(runDir, 'challenger-recheck-record.json'), JSON.stringify({
      verdict: 'objections',
      objections: [{
        id: 'ROBJ-1',
        text: 'The answer adds a monthly operating review the evidence never names.',
        basis: 'No review meeting appears in the frozen evidence.',
        kind: 'invention'
      }]
    }, null, 2) + '\n');
    fs.writeFileSync(path.join(runDir, 'challenger-recheck-answers-record.json'), JSON.stringify({
      answers: [{
        objection_id: 'ROBJ-1',
        disposition: 'accepted',
        response: 'Accepted. The review is removed.'
      }],
      answeredObjectionIds: ['ROBJ-1']
    }, null, 2) + '\n');

    var parked = HumanDecision.runParkForHumanDecisionStage({ runDir: runDir });
    assert.strictEqual(parked.state, 'parked');
    assert.ok(fs.existsSync(path.join(runDir, 'human-decision-request.md')), 'the request is written');
    var requestText = fs.readFileSync(path.join(runDir, 'human-decision-request.md'), 'utf8');
    assert.ok(/ROBJ-1 \(invention\)/.test(requestText), 'the request names the objection and its kind');
    assert.ok(/monthly operating review/.test(requestText), 'the request names the invented claim');

    fs.writeFileSync(path.join(runDir, 'human-decision.json'), JSON.stringify({ decision: 'looks fine' }) + '\n');
    var freeText = HumanDecision.runParkForHumanDecisionStage({ runDir: runDir });
    assert.strictEqual(freeText.state, 'parked');

    fs.writeFileSync(path.join(runDir, 'human-decision.json'), JSON.stringify({ decision: 'proceed' }) + '\n');
    var proceed = HumanDecision.runParkForHumanDecisionStage({ runDir: runDir });
    assert.strictEqual(proceed.state, 'proceed');
    var record = JSON.parse(fs.readFileSync(path.join(runDir, 'human-decision-record.json'), 'utf8'));
    assert.strictEqual(record.state, 'proceed');

    var again = HumanDecision.runParkForHumanDecisionStage({ runDir: runDir });
    assert.strictEqual(again.state, 'proceed', 'the resolved decision is returned on a second run');
  });
});

test('human decision: return-to-discovery records its reason', function () {
  withScratchFolder(function (scratchDir) {
    var runDir = path.join(scratchDir, 'run');
    fs.mkdirSync(runDir, { recursive: true });
    fs.writeFileSync(path.join(runDir, 'challenger-recheck-record.json'), JSON.stringify({
      verdict: 'objections',
      objections: [{ id: 'ROBJ-1', text: 'x', basis: 'y', kind: 'gate-break' }]
    }, null, 2) + '\n');
    fs.writeFileSync(path.join(runDir, 'human-decision.json'), JSON.stringify({
      decision: 'return-to-discovery', reason: 'the revision is not trustworthy'
    }) + '\n');
    var result = HumanDecision.runParkForHumanDecisionStage({ runDir: runDir });
    assert.strictEqual(result.state, 'return-to-discovery');
    assert.strictEqual(result.reason, 'the revision is not trustworthy');
  });
});

/* ---------- gate report: the re-check section ---------- */

function fullReportRecords(recheck, recheckAnswers, humanDecision) {
  var medians = {
    'Problem clarity': 5,
    'Accuracy & traceability': 5,
    'Prioritization logic': 5,
    'Measurable success': 5
  };
  return {
    standardVersion: 'IntentGate Standard v1.3',
    evidenceVersion: 'test-v1',
    packageVersion: 1,
    intakeClassification: { lane: 'full-gate', triggersFound: ['the number is used company-wide or by customers (intake question 1)'] },
    originatingRequestId: 'REQ-TEST-1',
    pregateRecord: { outcome: 'match', seatCount: 4, mismatchedSeatCount: 0, declaredProblem: 'the test problem' },
    panelRecord: {
      seats: [{
        seatName: 'PM–Strategy',
        scores: { 'Problem clarity': 5, 'Accuracy & traceability': 5, 'Prioritization logic': 5, 'Measurable success': 5 }
      }],
      medians: medians, total: 20, flaggedSpreads: []
    },
    objections: [{ id: 'OBJ-1', text: 'x', basis: 'y' }],
    answers: [{ objection_id: 'OBJ-1', disposition: 'accepted', response: 'fixed' }],
    verdict: { verdict: 'PASS', reasons: [] },
    confirmationState: 'confirmed',
    confirmationReason: null,
    recheck: recheck || null,
    recheckAnswers: recheckAnswers || null,
    humanDecision: humanDecision || null
  };
}

test('gate report: no re-check record means no re-check section', function () {
  var text = GateReport.renderGateReport(fullReportRecords());
  assert.ok(!/Challenger re-check/.test(text), 'the section is absent without a re-check record');
  assert.ok(/^\*\*Verdict: PASS\*\*$/m.test(text), 'the verdict line is still present');
});

test('gate report: a clean re-check is named as finding nothing new', function () {
  var text = GateReport.renderGateReport(fullReportRecords({ verdict: 'clean', objections: [] }));
  assert.ok(/Challenger re-check \(P-021\)/.test(text), 'the section is present');
  assert.ok(/found nothing new/.test(text), 'the clean outcome is stated');
});

test('gate report: re-check objections name their kind and answer, and a human proceed is recorded', function () {
  var text = GateReport.renderGateReport(fullReportRecords(
    { verdict: 'objections', objections: [{ id: 'ROBJ-1', text: 'The answer adds a monthly operating review.', basis: 'No review in the evidence.', kind: 'invention' }] },
    { answers: [{ objection_id: 'ROBJ-1', disposition: 'accepted', response: 'Removed.' }], answeredObjectionIds: ['ROBJ-1'] },
    { state: 'proceed', decidedAt: '2026-12-03T00:00:00.000Z', reason: null }
  ));
  assert.ok(/ROBJ-1 \(invention\)/.test(text), 'the objection and its kind are named');
  assert.ok(/accepted — Removed\./.test(text), 'the answer and its disposition are named');
  assert.ok(/Human decision: proceed/.test(text), 'the human proceed is recorded');
});

test('gate report: a human return-to-discovery is recorded and the run ends there', function () {
  var text = GateReport.renderGateReport(fullReportRecords(
    { verdict: 'objections', objections: [{ id: 'ROBJ-1', text: 'x', basis: 'y', kind: 'invention' }] },
    { answers: [{ objection_id: 'ROBJ-1', disposition: 'accepted', response: 'Removed.' }], answeredObjectionIds: ['ROBJ-1'] },
    { state: 'return-to-discovery', decidedAt: '2026-12-03T00:00:00.000Z', reason: 'not trustworthy' }
  ));
  assert.ok(/Human decision: return to discovery/.test(text), 'the human return-to-discovery is recorded');
  assert.ok(/does not proceed to confirmation/.test(text), 'the report states the run ends here');
});

/* ---------- runner: the re-check runs in sequence (end to end, stub mind) ---------- */

/* A full-gate use case in a scratch folder: the REQ-1024 intake
 * answers (four triggers), seed only, no mock server needed. */
function fullGateUseCaseDir(scratchDir) {
  var useCaseDir = path.join(scratchDir, 'use-case');
  fs.mkdirSync(useCaseDir, { recursive: true });
  fs.writeFileSync(path.join(useCaseDir, 'use-case.json'), JSON.stringify({
    name: 'test-full-gate',
    confirmingCustomerName: 'Marcus Bell',
    seedFiles: ['seed-request.md']
  }, null, 2) + '\n');
  fs.writeFileSync(path.join(useCaseDir, 'intake-answers.json'), JSON.stringify({
    answers: {
      whoElseUsesIt: 'whole-company',
      ifWrongForADay: 'leadership-or-customers-see-it',
      anythingElseFeedsOffIt: 'an-ai-tool',
      oneTimeOrOngoing: 'ongoing',
      changesDefinitionOrCalculation: 'changes-definition'
    },
    originatingRequestId: 'REQ-TEST-1',
    originatingRequestSummary: 'Revenue reporting definitions',
    requesterName: 'Marcus Bell'
  }, null, 2) + '\n');
  fs.writeFileSync(path.join(useCaseDir, 'collection-plan.json'), JSON.stringify({ fetches: [] }, null, 2) + '\n');
  fs.writeFileSync(path.join(useCaseDir, 'seed-request.md'),
    '# Customer Evidence — Artifact 1: The Request\n\n' + ARTIFACT_ONE_TEXT + '\n');
  return useCaseDir;
}

function seatFixtureText(callId) {
  var slots = {
    sufferer: 'Alicia Gomez, Revenue Operations Manager',
    moment: 'assembling the November board prep and needing October recognized revenue by region in a CSV file',
    cause: 'she must group the numbers by hand from the dashboard'
  };
  var fields = {
    pregate_top: 'Alicia Gomez must group October recognized revenue by hand for the board prep',
    pregate_runner_up: 'a neighbouring problem, set aside',
    pregate_top_slots: slots,
    pregate_package_slots: slots,
    pregate_matches_declared: true,
    pregate_match_reason: 'Same on all three slots: sufferer, moment, and cause.',
    scores: { 'Problem clarity': 5, 'Accuracy & traceability': 5, 'Prioritization logic': 5, 'Measurable success': 5 },
    reasons: {
      'Problem clarity': 'the problem is stated in one sentence a stranger could repeat',
      'Accuracy & traceability': 'every figure traces to a frozen source',
      'Prioritization logic': 'the order follows the customer\u2019s own order',
      'Measurable success': 'each measure has a current value and a target'
    },
    citations: ['the standard: the pre-gate judges sameness slot by slot']
  };
  return callId + ' reads the package.\n\n```json\n' + JSON.stringify(fields, null, 2) + '\n```\n';
}

function challengerFixtureText() {
  return 'One attack, at a specific point.\n\n```json\n' + JSON.stringify({
    objections: [{
      id: 'OBJ-1',
      text: 'Section 4, R1: the CSV is the whole ask, yet the package also promises Alicia\'s check as a requirement — the check is her working step, not a buildable requirement.',
      basis: 'Artifact 1 (Alicia Gomez): "I will check the file against the dashboard before anything from it goes into the board pack."'
    }]
  }) + '\n```\n';
}

function challengerAnswersFixtureText() {
  return 'The drafting run answers the one objection.\n\n```json\n' + JSON.stringify({
    answers: [{
      objection_id: 'OBJ-1',
      disposition: 'accepted in part',
      response: 'Accepted in part. Alicia\'s check stays a requirement because the file is only usable once checked; the wording now says so plainly.'
    }]
  }) + '\n```\n';
}

function fullGateStubDir(scratchDir) {
  var stubDir = path.join(scratchDir, 'stub-fixtures');
  fs.mkdirSync(stubDir, { recursive: true });
  fs.writeFileSync(path.join(stubDir, 'drafting.response.md'), draftingFixtureText(false));
  ['seat-strategy', 'seat-delivery', 'seat-customer-advocate', 'seat-customer-persona'].forEach(function (callId) {
    fs.writeFileSync(path.join(stubDir, callId + '.response.md'), seatFixtureText(callId));
  });
  fs.writeFileSync(path.join(stubDir, 'challenger.response.md'), challengerFixtureText());
  fs.writeFileSync(path.join(stubDir, 'challenger-answers.response.md'), challengerAnswersFixtureText());
  fs.writeFileSync(path.join(stubDir, 'challenger-recheck.response.md'), cleanRecheckResponseText());
  return stubDir;
}

test('runner: a full-gate stub run issues the re-check after the answers, and a clean re-check lets it park at confirmation', async function () {
  await withScratchFolderAsync(async function (scratchDir) {
    var useCaseDir = fullGateUseCaseDir(scratchDir);
    var runDir = path.join(scratchDir, 'run');
    var stubDir = fullGateStubDir(scratchDir);

    var summary = await RunPmAgent.runPmAgent([
      '--use-case', useCaseDir,
      '--run-dir', runDir,
      '--mind', 'stub',
      '--stub-fixtures', stubDir,
      '--mock-base-url', 'http://127.0.0.1:1'
    ]);

    assert.strictEqual(summary.status, 'PARKED_AT_CONFIRMATION');
    assert.strictEqual(summary.verdict, 'PASS');
    var recheck = JSON.parse(fs.readFileSync(path.join(runDir, 'challenger-recheck-record.json'), 'utf8'));
    assert.strictEqual(recheck.verdict, 'clean');
    assert.strictEqual(fs.existsSync(path.join(runDir, 'challenger-recheck-answers-record.json')), false, 'no re-check answers record when the re-check is clean');
    assert.strictEqual(fs.existsSync(path.join(runDir, 'human-decision-request.md')), false, 'no human decision is sought when the re-check is clean');
    var verdict = JSON.parse(fs.readFileSync(path.join(runDir, 'gate-verdict.json'), 'utf8'));
    assert.strictEqual(verdict.verdict, 'PASS');
    assert.strictEqual(verdict.total, 20);
    var reportText = fs.readFileSync(path.join(runDir, 'gate-report.md'), 'utf8');
    assert.ok(/Challenger re-check \(P-021\)/.test(reportText), 'the gate report names the re-check');
    assert.ok(/found nothing new/.test(reportText), 'the gate report states the clean outcome');
    var events = readRunLogEvents(runDir);
    var stageOrder = events.filter(function (event) {
      return event.event === 'stage-completed' && (
        event.stage === 'answerChallengerObjections' ||
        event.stage === 'runChallengerRecheck' ||
        event.stage === 'computeGateVerdict'
      );
    }).map(function (event) { return event.stage; });
    assert.deepStrictEqual(stageOrder, ['answerChallengerObjections', 'runChallengerRecheck', 'computeGateVerdict'],
      'the re-check runs after the answers and before the verdict: ' + stageOrder.join(', '));
    /* The re-check call is logged the same way, in the one stream:
     * an issued and an answered event for 'challenger-recheck',
     * with references to the request and the response — never the
     * full text — plus the stage, agent, and schema. No separate
     * call-log file is written. */
    assert.strictEqual(fs.existsSync(path.join(runDir, 'mind-call-log.json')), false, 'a separate mind-call-log.json was written');
    var recheckEvents = events.filter(function (event) {
      return event.call && event.call.callId === 'challenger-recheck';
    });
    assert.ok(recheckEvents.length >= 2, 'the run log does not hold an issued and an answered event for the re-check');
    var recheckAnswered = recheckEvents.filter(function (event) { return event.event === 'mind-call-answered'; });
    assert.strictEqual(recheckAnswered.length, 1, 'the run log does not hold exactly one answered re-check event');
    assert.strictEqual(recheckAnswered[0].call.status, 'answered');
    assert.strictEqual(recheckAnswered[0].call.stage, 'runChallengerRecheck');
    assert.strictEqual(recheckAnswered[0].call.agent, 'pm-agent');
    assert.strictEqual(recheckAnswered[0].call.schema, 'challenger-recheck');
    assert.ok(recheckAnswered[0].call.request && recheckAnswered[0].call.request.kind === 'artifact', 'the re-check event has no request reference');
    assert.ok(recheckAnswered[0].call.response && recheckAnswered[0].call.response.kind === 'artifact', 'the re-check event has no response reference');
  });
});

/* Harness (same shape as the trust view's runner; test bodies may
 * return promises — each is awaited in turn). */
test('Challenger prompt specifies a single basis string even with multiple citations', function () {
  var root = path.resolve(__dirname, '..', '..', '..', '..');
  var prompt = ChallengerReview.assembleChallengerPrompt(root, 'Frozen evidence.', 'Intent package.');
  assert.match(prompt, /"basis": one JSON string/);
  assert.match(prompt, /several sources apply, put them in that same string/);
  assert.match(prompt, /"basis": "Artifact 1A:[^"\n]+; Artifact 2:[^"\n]+"/);
});

test('Challenger recheck prompt specifies a single basis string even with multiple citations', function () {
  var root = path.resolve(__dirname, '..', '..', '..', '..');
  var prompt = ChallengerRecheck.assembleRecheckPrompt(root, 'Frozen evidence.', 'Intent package.', []);
  assert.match(prompt, /"basis": one JSON string/);
  assert.match(prompt, /several sources apply, put them in that same string/);
  assert.ok(prompt.includes('"basis": "Artifact 1A describes the incident; Artifact 2 does not define the new metric."'));
});

['challenger', 'challenger-recheck'].forEach(function (callId) {
  test('runner: ' + callId + ' rejects and logs an array basis through retry exhaustion', async function () {
    await withScratchFolderAsync(async function (scratchDir) {
      var isRecheck = callId === 'challenger-recheck';
      var stage = isRecheck ? 'runChallengerRecheck' : 'runChallengerReview';
      var useCaseDir = fullGateUseCaseDir(scratchDir);
      var runDir = path.join(scratchDir, 'run');
      var stubDir = fullGateStubDir(scratchDir);
      var objection = { id: isRecheck ? 'ROBJ-1' : 'OBJ-1', text: 'Review the scope.', basis: ['Artifact 1', 'Artifact 2'] };
      if (isRecheck) objection.kind = 'gate-break';
      var fields = { objections: [objection] };
      if (isRecheck) fields.verdict = 'objections';
      var response = '\x60\x60\x60json\n' + JSON.stringify(fields) + '\n\x60\x60\x60\n';
      var responsePath = path.join('mind-calls', callId + '.response.md');
      fs.writeFileSync(path.join(stubDir, callId + '.response.md'), response);
      var args = ['--use-case', useCaseDir, '--run-dir', runDir, '--mind', 'stub', '--stub-fixtures', stubDir];
      for (var attempt = 1; attempt <= Mind.MAX_INVALID_ATTEMPTS + 1; attempt++) {
        var exhausted = attempt > Mind.MAX_INVALID_ATTEMPTS;
        var summary = await RunPmAgent.runPmAgent(args);
        assert.strictEqual(summary.status, exhausted ? 'MIND_CALL_FAILED' : 'MIND_CALL_INVALID');
        assert.strictEqual(summary.stoppedAtStage, stage);
        ['confirmation-request.md', 'human-decision-request.md', 'handoff', callId + '-record.json'].forEach(function (file) {
          assert.strictEqual(fs.existsSync(path.join(runDir, file)), false, file + ' must not exist');
        });
        var event = readRunLogEvents(runDir).filter(function (entry) {
          return entry.call && entry.call.callId === callId && entry.event === (exhausted ? 'mind-call-failed' : 'mind-call-invalid');
        }).pop();
        assert.ok(event);
        assert.strictEqual(event.runId, path.basename(runDir));
        assert.strictEqual(event.stage, stage);
        assert.strictEqual(event.call.attempts, attempt);
        assert.ok(event.call.errors.includes('objections[0].basis: expected a string, found an array'));
        assert.strictEqual(event.call.response.path, responsePath);
        assert.strictEqual(fs.readFileSync(path.join(runDir, responsePath), 'utf8'), response);
        assert.strictEqual(event.call.response.sha256, require('node:crypto').createHash('sha256').update(response).digest('hex'));
        if (!exhausted) {
          var feedback = fs.readFileSync(path.join(runDir, 'mind-calls', callId + '.feedback.md'), 'utf8');
          assert.strictEqual(event.call.feedback, feedback);
          assert.match(feedback, new RegExp('attempt ' + attempt + ' of ' + (Mind.MAX_INVALID_ATTEMPTS + 1)));
        } else {
          assert.strictEqual(event.call.feedback, null);
        }
      }
    });
  });
});

var passed = 0;
var failed = 0;
(async function runAllTests() {
  for (var i = 0; i < tests.length; i++) {
    var entry = tests[i];
    try {
      await entry.run();
      passed++;
      console.log('  ok   ' + entry.name);
    } catch (err) {
      failed++;
      console.log('  FAIL ' + entry.name + ' — ' + err.message);
    }
  }
  console.log('\n' + passed + ' passed, ' + failed + ' failed, ' + tests.length + ' total');
  process.exit(failed === 0 ? 0 : 1);
})();
