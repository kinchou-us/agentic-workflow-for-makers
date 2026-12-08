/*
 * runTraceabilitySpotCheck.js — Act 1, the fast lane's light check:
 * the traceability spot-check (IntentGate Standard v1.2, "The fast
 * lane" and "The lane routes discovery").
 *
 * The fast lane skips the pre-gate and the scoring panel + Challenger.
 * Its light check is this: for each must-solve requirement in the
 * drafted package's section 4, follow its trace back to the cited
 * evidence and check the cited evidence actually says what the
 * requirement claims.
 *
 * The check is mechanical, and deliberately strict. A trace is
 * followable when it names an artifact ("Artifact N") and quotes
 * words from it; the quoted words (whitespace- and case-normalized,
 * curly quotes straightened) must appear in that artifact's frozen
 * text. Every requirement must also name an accountable owner and
 * carry a grade (direct / inferred) — the Standard requires a named
 * owner before a pass, and a trace with no grade states no evidence
 * basis. A package with no requirements rows fails: nothing was
 * checked, so nothing passed.
 *
 * A failed spot-check is NOT a rejection. Per the Standard, it
 * escalates the package to the full gate (verdict ESCALATE), where
 * the panel and the Challenger judge it. The strictness is safe
 * because the failure path is a fuller check, not a closed door.
 *
 * Plain node, no dependencies.
 */
'use strict';

var fs = require('node:fs');
var path = require('node:path');

var RunLog = require('../shared/logRunEvent.js');
var TemplateValidation = require('./validatePackageAgainstTemplate.js');

var STAGE_NAME = 'runTraceabilitySpotCheck';
var AGENT_NAME = 'pm-agent';
var MIN_QUOTED_WORDS_LENGTH = 10;

/* Normalizes text for the words check: curly quotes become
 * straight quotes, every whitespace run becomes one space, case is
 * folded. The words must be there; a capital at a sentence start
 * or a line break in the evidence is not a failure. */
function normalizeForWordMatch(text) {
  return text
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/* Strips edge punctuation from a normalized quote for the words
 * check. The drafting run quotes a span of the evidence; the
 * punctuation at the very edges of that span (a period where the
 * evidence carries an em-dash and the sentence runs on, a comma,
 * a closing quote) is not the claim — the words are. Only the
 * edges are stripped; punctuation inside the quote still has to
 * match. A quote that is only punctuation strips to nothing and
 * is uncheckable. */
function stripEdgePunctuation(normalizedText) {
  return normalizedText.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');
}

/* Parses the requirements table out of a section body. The table's
 * header names the columns (ID | Requirement | Trace | Grade |
 * Cost-if-wrong | Owner); each row is one requirement. Rows that do
 * not carry all six cells are returned with the cells they have,
 * and flagged unparseable by the caller. Returns
 * [ { id, requirement, trace, grade, costIfWrong, owner, raw } ]. */
function parseRequirementsTable(sectionBody) {
  var rows = [];
  sectionBody.split('\n').forEach(function (line) {
    var trimmed = line.trim();
    if (trimmed.indexOf('|') !== 0) return;
    var cells = trimmed.split('|').slice(1, -1).map(function (cell) { return cell.trim(); });
    if (cells.length === 0) return;
    if (/^ID$/i.test(cells[0])) return; /* the header row */
    if (/^-+$/.test(cells[0])) return; /* the separator row */
    rows.push({
      id: cells[0] || '',
      requirement: cells[1] || '',
      trace: cells[2] || '',
      grade: cells[3] || '',
      costIfWrong: cells[4] || '',
      owner: cells[5] || '',
      raw: trimmed,
      cellCount: cells.length
    });
  });
  return rows;
}

/* Parses one trace cell ("person + artifact + words"). Returns
 * { artifactNumber, quotedWords } or null when the cell names no
 * artifact number or quotes no words. */
function parseTraceCell(traceCell) {
  var artifactMatch = /Artifact\s+(\d+)/i.exec(traceCell);
  /* The quote is read from the original cell (curly quotes count
   * as quotes too); the normalized form is only for matching. */
  var rawQuoteMatch = /["“]([^"”]+)["”]/.exec(traceCell);
  if (!artifactMatch || !rawQuoteMatch) return null;
  return {
    artifactNumber: parseInt(artifactMatch[1], 10),
    quotedWords: rawQuoteMatch[1].trim()
  };
}

/* Indexes the frozen evidence by artifact number: each frozen file
 * labels its artifact in its text ("Artifact 1: The Request").
 * Returns { byNumber: { N: { file, text } }, unmappedFiles: [...] }. */
function indexFrozenEvidenceByArtifact(frozenEvidenceDir, manifestItems) {
  var byNumber = {};
  var unmappedFiles = [];
  manifestItems.forEach(function (item) {
    var filePath = path.join(frozenEvidenceDir, item.frozenAs);
    if (!fs.existsSync(filePath)) return;
    var text = fs.readFileSync(filePath, 'utf8');
    var labelMatch = /Artifact\s+(\d+)/i.exec(text);
    if (labelMatch) {
      byNumber[parseInt(labelMatch[1], 10)] = { file: item.frozenAs, text: text };
    } else {
      unmappedFiles.push(item.frozenAs);
    }
  });
  return { byNumber: byNumber, unmappedFiles: unmappedFiles };
}

/* Checks one requirement's trace against the frozen evidence.
 * Returns { requirementId, passed, problems, trace } where trace
 * carries the parsed trace (or null when unparseable). */
function checkOneRequirement(requirement, artifactIndex) {
  var problems = [];
  var parsedTrace = parseTraceCell(requirement.trace);

  if (requirement.cellCount !== 6) {
    problems.push('the requirements row does not carry all six columns (found ' + requirement.cellCount + ')');
  }
  if (!parsedTrace) {
    problems.push('the trace does not name an artifact and quote words from it, so it cannot be followed back to the evidence');
  } else {
    var quoteToFind = stripEdgePunctuation(normalizeForWordMatch(parsedTrace.quotedWords));
    if (quoteToFind.length < MIN_QUOTED_WORDS_LENGTH) {
      problems.push('the quoted words are too short to check (' + quoteToFind.length + ' characters)');
    }
    var artifact = artifactIndex.byNumber[parsedTrace.artifactNumber];
    if (!artifact) {
      problems.push('the trace names Artifact ' + parsedTrace.artifactNumber + ', which is not in the frozen evidence');
    } else if (quoteToFind.length >= MIN_QUOTED_WORDS_LENGTH &&
        normalizeForWordMatch(artifact.text).indexOf(quoteToFind) === -1) {
      problems.push('Artifact ' + parsedTrace.artifactNumber + ' does not say the words the trace quotes');
    }
  }
  if (!requirement.owner) {
    problems.push('no accountable owner is named');
  }
  var grade = requirement.grade.trim().toLowerCase();
  if (grade !== 'direct' && grade !== 'inferred') {
    problems.push('no grade is given (direct or inferred) — the trace states no evidence basis');
  }

  return {
    requirementId: requirement.id || '(no ID)',
    requirement: requirement.requirement,
    trace: requirement.trace,
    grade: requirement.grade,
    costIfWrong: requirement.costIfWrong,
    owner: requirement.owner,
    parsedTrace: parsedTrace,
    passed: problems.length === 0,
    problems: problems
  };
}

/* Runs the spot-check over a package's text and a frozen-evidence
 * folder. Returns { outcome: 'pass' | 'fail', checks, failedRequirementIds }.
 * Pure: it reads files only through its arguments. */
function checkTraceabilitySpotCheck(packageText, frozenEvidenceDir, manifestItems) {
  var sections = TemplateValidation.extractNumberedSections(packageText);
  var requirementsSection = null;
  sections.forEach(function (section) {
    if (section.number === 4) requirementsSection = section;
  });
  if (!requirementsSection) {
    return {
      outcome: 'fail',
      checks: [],
      failedRequirementIds: [],
      problems: ['the package has no section 4 (Requirements) to spot-check']
    };
  }

  var requirements = parseRequirementsTable(requirementsSection.body);
  var artifactIndex = indexFrozenEvidenceByArtifact(frozenEvidenceDir, manifestItems);
  var checks = requirements.map(function (requirement) {
    return checkOneRequirement(requirement, artifactIndex);
  });
  var failedRequirementIds = checks
    .filter(function (check) { return !check.passed; })
    .map(function (check) { return check.requirementId; });

  var outcome = 'pass';
  var problems = [];
  if (checks.length === 0) {
    outcome = 'fail';
    problems.push('no must-solve requirements were found in section 4 — nothing was checked, so nothing passed');
  }
  if (failedRequirementIds.length > 0) {
    outcome = 'fail';
    problems.push(failedRequirementIds.length + ' of ' + checks.length + ' must-solve requirement trace(s) did not hold: ' + failedRequirementIds.join(', '));
  }

  return { outcome: outcome, checks: checks, failedRequirementIds: failedRequirementIds, problems: problems };
}

/* Renders the spot-check record in plain words: one line per
 * requirement, what was checked, and what failed (if anything). */
function renderSpotCheckRecord(result) {
  var lines = ['# Traceability Spot-Check (Fast Lane)', ''];
  lines.push('**Result: ' + (result.outcome === 'pass' ? 'PASS' : 'FAIL') + ' — ' +
    result.checks.filter(function (check) { return check.passed; }).length + ' of ' +
    result.checks.length + ' must-solve requirement trace(s) hold.**');
  lines.push('');
  if (result.problems) {
    result.problems.forEach(function (problem) { lines.push('- ' + problem); });
    lines.push('');
  }
  result.checks.forEach(function (check) {
    lines.push('- **' + check.requirementId + '**: ' + (check.passed ? 'trace holds' : 'trace does NOT hold'));
    lines.push('  - Requirement: ' + check.requirement);
    lines.push('  - Trace checked: ' + check.trace);
    lines.push('  - Grade: ' + (check.grade || '(none)') + ' · Owner: ' + (check.owner || '(none)'));
    check.problems.forEach(function (problem) { lines.push('  - Problem: ' + problem); });
  });
  lines.push('');
  if (result.outcome === 'fail') {
    lines.push('A failed spot-check escalates the package to the full gate (IntentGate Standard v1.2, "The fast lane") — it is not a rejection.');
  } else {
    lines.push('Every must-solve requirement\'s trace was followed back to the cited evidence, and the evidence says what the requirement claims.');
  }
  lines.push('');
  return lines.join('\n');
}

/* Runs the traceability spot-check stage.
 *   context.runDir
 * Reads <runDir>/customer-intent-package.md and the frozen evidence,
 * writes traceability-spot-check.json and traceability-spot-check.md.
 * Returns { outcome: 'pass' | 'fail', ... }.
 * Skips (idempotently) when the record already exists. */
function runTraceabilitySpotCheckStage(context) {
  var resultPath = path.join(context.runDir, 'traceability-spot-check.json');
  if (fs.existsSync(resultPath)) {
    var existing = JSON.parse(fs.readFileSync(resultPath, 'utf8'));
    RunLog.logRunEvent(context.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-skipped',
      inputs: [resultPath], outputs: [existing.outcome], outcome: 'skipped',
      detail: 'Traceability spot-check already filed: ' + existing.outcome + ' (' +
        existing.checks.filter(function (check) { return check.passed; }).length + ' of ' +
        existing.checks.length + ' requirement trace(s) hold).'
    });
    return existing;
  }

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-started',
    inputs: ['customer-intent-package.md', 'frozen-evidence/'], outputs: [],
    outcome: 'ok',
    detail: 'Spot-checking every must-solve requirement\'s trace back to the cited evidence.'
  });

  var packageText = fs.readFileSync(path.join(context.runDir, 'customer-intent-package.md'), 'utf8');
  var manifest = JSON.parse(fs.readFileSync(path.join(context.runDir, 'frozen-evidence', 'evidence-manifest.json'), 'utf8'));
  var result = checkTraceabilitySpotCheck(packageText, path.join(context.runDir, 'frozen-evidence'), manifest.items);

  fs.writeFileSync(resultPath, JSON.stringify(result, null, 2) + '\n');
  fs.writeFileSync(path.join(context.runDir, 'traceability-spot-check.md'), renderSpotCheckRecord(result));

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-completed',
    inputs: ['customer-intent-package.md'], outputs: [resultPath],
    outcome: result.outcome,
    detail: result.outcome === 'pass'
      ? 'Traceability spot-check passed: all ' + result.checks.length + ' must-solve requirement trace(s) hold.'
      : 'Traceability spot-check FAILED: ' + (result.problems || []).join('; ') + ' — the package escalates to the full gate.'
  });

  return result;
}

module.exports = {
  normalizeForWordMatch: normalizeForWordMatch,
  stripEdgePunctuation: stripEdgePunctuation,
  parseRequirementsTable: parseRequirementsTable,
  parseTraceCell: parseTraceCell,
  indexFrozenEvidenceByArtifact: indexFrozenEvidenceByArtifact,
  checkOneRequirement: checkOneRequirement,
  checkTraceabilitySpotCheck: checkTraceabilitySpotCheck,
  renderSpotCheckRecord: renderSpotCheckRecord,
  runTraceabilitySpotCheckStage: runTraceabilitySpotCheckStage
};
