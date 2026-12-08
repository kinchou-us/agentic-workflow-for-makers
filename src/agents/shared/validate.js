/*
 * validate.js — response-shape validation for mind calls.
 *
 * A mind call's answer is a Markdown file: the machine-read fields live
 * in a single fenced ```json block, and anything a human might want to
 * read (reasoning in the open, caveats, colour) goes outside the block
 * as prose. This module extracts the FIRST fenced json block, parses
 * it, and checks the fields against the named call schema.
 *
 * The schemas are the contract between the machinery and the mind:
 * the mind proposes its judgments as fields; the machinery only ever
 * reads the fields its rules name, and a response whose fields do not
 * match the schema is invalid — never partially trusted. Every error
 * names the field, what was expected, and what was found, so the
 * feedback file (see mind.js) can be written in plain language.
 *
 * Deliberately domain-free: schemas name shapes (scores, objections,
 * verdicts), never a project, a person, or a ticket.
 *
 * Plain node, no dependencies. Used via require() from mind.js and
 * from the test suite.
 */
'use strict';

/* The four scored dimensions a seat-scores call must carry. */
var DIMENSIONS = [
  'Problem clarity',
  'Accuracy & traceability',
  'Prioritization logic',
  'Measurable success'
];

var DISPOSITIONS = ['accepted', 'accepted in part', 'rebutted'];
var ASSESSMENT_VERDICTS = ['green', 'yellow', 'red'];

/* ---------- small helpers ---------- */

/* How a found value is described in an error message. Strings are
 * single-quoted so that  found 'high'  reads differently from  found 9. */
function foundDesc(value) {
  if (value === undefined) return 'nothing (the field is missing)';
  if (value === null) return 'null';
  if (typeof value === 'string') return "'" + value + "'";
  if (Array.isArray(value)) return 'an array';
  if (typeof value === 'object') return 'an object';
  return String(value);
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function checkString(errors, path, value, nonEmpty) {
  if (typeof value !== 'string') {
    errors.push(path + ': expected a string, found ' + foundDesc(value));
    return;
  }
  if (nonEmpty && value.trim().length === 0) {
    errors.push(path + ': expected a non-empty string, found an empty string');
  }
}

/* An array whose every item is a string. `min` is the minimum length
 * (0 when the schema states no minimum). */
function checkStringArray(errors, path, value, min) {
  if (!Array.isArray(value)) {
    errors.push(path + ': expected an array of strings, found ' + foundDesc(value));
    return;
  }
  if (value.length < min) {
    errors.push(path + ': expected at least ' + min + ' item(s), found ' + value.length);
  }
  value.forEach(function (item, i) {
    if (typeof item !== 'string') {
      errors.push(path + '[' + i + ']: expected a string, found ' + foundDesc(item));
    }
  });
}

function checkEnum(errors, path, value, allowed) {
  if (allowed.indexOf(value) === -1) {
    errors.push(path + ': expected one of ' + allowed.join(' | ') + ', found ' + foundDesc(value));
  }
}

function checkBoolean(errors, path, value) {
  if (typeof value !== 'boolean') {
    errors.push(path + ': expected a boolean, found ' + foundDesc(value));
  }
}

function checkScore(errors, path, value) {
  if (!(Number.isInteger(value) && value >= 1 && value <= 5)) {
    errors.push(path + ': expected integer 1..5, found ' + foundDesc(value));
  }
}

/* ---------- the schemas ----------
 * Each schema is a function(fields, errors) that pushes one error per
 * problem found. A field the schema does not name is ignored: the
 * machinery reads only the fields its rules name. */

/* A problem stated in its three slots (IntentGate Standard v1.2,
 * Step 0b): who hurts, the painful moment, the underlying cause.
 * Sameness is judged slot by slot, never by wording. */
function checkProblemSlots(errors, path, value) {
  if (!isPlainObject(value)) {
    errors.push(path + ': expected an object of problem slots, found ' + foundDesc(value));
    return;
  }
  checkString(errors, path + '.sufferer', value.sufferer, true);
  checkString(errors, path + '.moment', value.moment, true);
  checkString(errors, path + '.cause', value.cause, true);
}

function checkSeatScores(fields, errors) {
  checkString(errors, 'pregate_top', fields.pregate_top, false);
  checkString(errors, 'pregate_runner_up', fields.pregate_runner_up, false);

  /* The seat's own slot-by-slot match judgment (added Nov 11, 2026,
   * fixing the run-002 false mismatch): the seat states its top
   * problem in slots, reads the package's declared problem back in
   * the same slots, and answers whether they are the same problem.
   * The machinery tallies these verdicts; it never compares words. */
  checkProblemSlots(errors, 'pregate_top_slots', fields.pregate_top_slots);
  checkProblemSlots(errors, 'pregate_package_slots', fields.pregate_package_slots);
  checkBoolean(errors, 'pregate_matches_declared', fields.pregate_matches_declared);
  checkString(errors, 'pregate_match_reason', fields.pregate_match_reason, true);

  if (!isPlainObject(fields.scores)) {
    errors.push('scores: expected an object of dimension scores, found ' + foundDesc(fields.scores));
  } else {
    DIMENSIONS.forEach(function (dim) {
      checkScore(errors, 'scores.' + dim, fields.scores[dim]);
    });
  }

  if (!isPlainObject(fields.reasons)) {
    errors.push('reasons: expected an object of per-dimension reasons, found ' + foundDesc(fields.reasons));
  } else {
    DIMENSIONS.forEach(function (dim) {
      checkString(errors, 'reasons.' + dim, fields.reasons[dim], true);
    });
  }

  checkStringArray(errors, 'citations', fields.citations, 1);
}

function checkChallenger(fields, errors) {
  if (!Array.isArray(fields.objections)) {
    errors.push('objections: expected an array, found ' + foundDesc(fields.objections));
    return;
  }
  if (fields.objections.length < 1) {
    errors.push('objections: expected at least 1 objection, found 0');
  }
  fields.objections.forEach(function (ob, i) {
    var path = 'objections[' + i + ']';
    if (!isPlainObject(ob)) {
      errors.push(path + ': expected an object, found ' + foundDesc(ob));
      return;
    }
    checkString(errors, path + '.id', ob.id, false);
    checkString(errors, path + '.text', ob.text, false);
    checkString(errors, path + '.basis', ob.basis, false);
  });
}

function checkChallengerAnswers(fields, errors) {
  if (!Array.isArray(fields.answers)) {
    errors.push('answers: expected an array, found ' + foundDesc(fields.answers));
    return;
  }
  if (fields.answers.length < 1) {
    errors.push('answers: expected at least 1 answer, found 0');
  }
  fields.answers.forEach(function (ans, i) {
    var path = 'answers[' + i + ']';
    if (!isPlainObject(ans)) {
      errors.push(path + ': expected an object, found ' + foundDesc(ans));
      return;
    }
    checkString(errors, path + '.objection_id', ans.objection_id, false);
    checkString(errors, path + '.response', ans.response, false);
    checkEnum(errors, path + '.disposition', ans.disposition, DISPOSITIONS);
  });
}

var RECHECK_VERDICTS = ['clean', 'objections'];
var RECHECK_OBJECTION_KINDS = ['invention', 'gate-break'];

/* The Challenger's second pass (Decision log P-021): it judges
 * only the changes the drafting run's answers describe — whether a
 * change invents a claim the evidence does not support, or breaks
 * the gate. A "clean" verdict carries no objections; an
 * "objections" verdict names at least one. */
function checkChallengerRecheck(fields, errors) {
  checkEnum(errors, 'verdict', fields.verdict, RECHECK_VERDICTS);
  if (!Array.isArray(fields.objections)) {
    errors.push('objections: expected an array, found ' + foundDesc(fields.objections));
    return;
  }
  fields.objections.forEach(function (ob, i) {
    var path = 'objections[' + i + ']';
    if (!isPlainObject(ob)) {
      errors.push(path + ': expected an object, found ' + foundDesc(ob));
      return;
    }
    checkString(errors, path + '.id', ob.id, false);
    checkString(errors, path + '.text', ob.text, false);
    checkString(errors, path + '.basis', ob.basis, false);
    checkEnum(errors, path + '.kind', ob.kind, RECHECK_OBJECTION_KINDS);
  });
  if (fields.verdict === 'clean' && fields.objections.length !== 0) {
    errors.push('objections: a "clean" verdict carries no objections, found ' + fields.objections.length);
  }
  if (fields.verdict === 'objections' && fields.objections.length < 1) {
    errors.push('objections: an "objections" verdict names at least 1 objection, found 0');
  }
}

function checkAssessment(fields, errors) {
  checkEnum(errors, 'verdict', fields.verdict, ASSESSMENT_VERDICTS);
  checkStringArray(errors, 'findings', fields.findings, 0);
  checkString(errors, 'costs', fields.costs, false);
  checkString(errors, 'phasing', fields.phasing, false);
}

function checkDiagnosis(fields, errors) {
  checkString(errors, 'root_cause', fields.root_cause, false);
  checkString(errors, 'file', fields.file, false);
  checkString(errors, 'line_hint', fields.line_hint, false);
  checkString(errors, 'evidence', fields.evidence, false);
}

function checkPatch(fields, errors) {
  checkString(errors, 'file', fields.file, false);
  checkString(errors, 'replacement', fields.replacement, false);
  checkString(errors, 'explanation', fields.explanation, false);
  checkStringArray(errors, 'requirement_ids', fields.requirement_ids, 0);
}

/* A freeform call's answer IS its prose (a drafted document); the
 * json block is only a label saying what the document is. Added
 * Nov 4, 2026 for the drafting call, whose response is the customer
 * intent package itself. */
function checkFreeform(fields, errors) {
  checkString(errors, 'artifact', fields.artifact, true);
}

/* The PM agent's product response inside the builder negotiation:
 * accept the engineering assessment as the commitment, or counter
 * and send it back for another round. A response that changes the
 * customer's own priority order cannot converge the negotiation —
 * priority changes need the customer's re-confirmation — so the
 * field is declared, and the negotiation machinery reads it.
 * Added Nov 4, 2026. */
var PRODUCT_RESPONSE_DECISIONS = ['accept', 'counter'];

function checkProductResponse(fields, errors) {
  checkEnum(errors, 'decision', fields.decision, PRODUCT_RESPONSE_DECISIONS);
  checkString(errors, 'notes', fields.notes, false);
  checkBoolean(errors, 'changes_customer_priorities', fields.changes_customer_priorities);
}

var SCHEMAS = {
  'seat-scores': checkSeatScores,
  'challenger': checkChallenger,
  'challenger-answers': checkChallengerAnswers,
  'challenger-recheck': checkChallengerRecheck,
  'assessment': checkAssessment,
  'diagnosis': checkDiagnosis,
  'patch': checkPatch,
  'freeform': checkFreeform,
  'product-response': checkProductResponse
};

var SCHEMA_NAMES = Object.keys(SCHEMAS);

/* ---------- extraction + validation ---------- */

/* Finds the FIRST fenced ```json block. Returns { jsonText, prose } —
 * prose is everything outside the block, trimmed — or null when the
 * response carries no json block at all. */
function extractJsonBlock(responseText) {
  var match = /```json[ \t]*\r?\n([\s\S]*?)```/.exec(responseText);
  if (!match) return null;
  var prose = (responseText.slice(0, match.index) + responseText.slice(match.index + match[0].length)).trim();
  return { jsonText: match[1], prose: prose };
}

/* Validates responseText against the named schema.
 * Returns { ok, fields, prose, errors }:
 *   ok     — true when the fields match the schema
 *   fields — the parsed fields object (null when there is nothing to read)
 *   prose  — the human text outside the json block
 *   errors — one plain-language string per shape problem
 * Throws on an unknown schema name: that is a caller bug, not a
 * shape problem in the mind's answer. */
function validateResponse(schemaName, responseText) {
  var check = SCHEMAS[schemaName];
  if (!check) throw new Error('unknown mind-call schema: ' + schemaName);

  var text = typeof responseText === 'string' ? responseText : '';
  var block = extractJsonBlock(text);
  if (!block) {
    return {
      ok: false,
      fields: null,
      prose: text.trim(),
      errors: ['no fenced ```json block found in the response — the machine-read fields must be in a single fenced json block, with any prose outside it']
    };
  }

  var fields;
  try {
    fields = JSON.parse(block.jsonText);
  } catch (err) {
    return {
      ok: false,
      fields: null,
      prose: block.prose,
      errors: ['the fenced json block is not valid JSON: ' + err.message]
    };
  }

  if (!isPlainObject(fields)) {
    return {
      ok: false,
      fields: null,
      prose: block.prose,
      errors: ['the fenced json block must hold a single object of fields, found ' + foundDesc(fields)]
    };
  }

  var errors = [];
  check(fields, errors);
  return { ok: errors.length === 0, fields: fields, prose: block.prose, errors: errors };
}

module.exports = {
  SCHEMAS: SCHEMAS,
  SCHEMA_NAMES: SCHEMA_NAMES,
  DIMENSIONS: DIMENSIONS,
  extractJsonBlock: extractJsonBlock,
  validateResponse: validateResponse
};
