/*
 * issueMindCallAndReadAnswer.js — how a stage performs one mind call.
 *
 * A stage assembles its prompt (including the field instructions for
 * the call's schema), then hands it to this helper, which:
 *
 *   1. files the request through the mind adapter (mind.js),
 *   2. when the run's mind mode is 'stub', asks the stub provider
 *      (answerMindCallsWithStub.js) to file the canned answer for
 *      this call — the provider swap lives here and nowhere else,
 *   3. reads the answer back through the adapter, which validates
 *      its shape against the call's schema.
 *
 * Returns one of:
 *   { outcome: 'answered', fields, prose }  — a valid answer is filed
 *   { outcome: 'awaiting' }                 — no answer filed yet
 *        (in-session mode: the runner stops and reports AWAITING_MIND)
 *   { outcome: 'invalid' | 'failed', errors } — the filed answer's
 *        shape is wrong; errors names every problem (mind.js has
 *        already written the feedback file and counted the attempt)
 *
 * Every step is written to the run log. Plain node, no dependencies.
 */
'use strict';

var Mind = require('./mind.js');
var StubProvider = require('./answerMindCallsWithStub.js');
var RunLog = require('./logRunEvent.js');

/* The standard footer a stage appends to its prompt: how the mind
 * must shape its answer for the named schema. `fieldListText` is the
 * stage's own plain-language list of the fields the schema requires.
 * Returns the footer text. */
function mindCallFormatInstructions(schemaName, fieldListText) {
  return [
    '',
    '---',
    '## How to answer (machine-read shape: "' + schemaName + '")',
    '',
    'Your answer is a Markdown file. Put the machine-read fields in a single fenced ```json block with exactly these fields:',
    '',
    fieldListText,
    '',
    'Write any reasoning, justification, or caveats as prose OUTSIDE the json block. The machinery reads only the json block\'s fields; prose is for the humans who will read the run record.'
  ].join('\n');
}

/* Issues one mind call and reads its answer.
 *   options.runDir         — the run folder
 *   options.callId         — the call's stable identifier
 *   options.promptText     — the full prompt, format footer included
 *   options.schemaName     — a schema name from validate.js
 *   options.mindMode       — 'stub' | 'in-session'
 *   options.stubFixtureDir — folder of canned stub answers (stub mode)
 *   options.agent          — 'pm-agent' | 'builder-agent' (for the log)
 *   options.stage          — the calling stage's name (for the log)
 * Returns the outcome object described in the header. */
function issueMindCallAndReadAnswer(options) {
  var issued = Mind.writeRequest(options.runDir, options.callId, options.promptText, options.schemaName, {
    stage: options.stage,
    agent: options.agent
  });
  /* The issue is logged once, with its content, by the mind adapter
   * (mind.js) — no second summary line here, or the run log would
   * carry two events for one call. */

  if (options.mindMode === 'stub' && issued.status !== 'already-answered') {
    var answeredCallIds = StubProvider.answerPendingMindCallsWithStub(options.runDir, options.stubFixtureDir);
    RunLog.logRunEvent(options.runDir, {
      agent: options.agent,
      stage: options.stage,
      event: 'mind-call-answered-by-stub',
      inputs: ['stubFixtureDir: ' + options.stubFixtureDir],
      outputs: answeredCallIds,
      outcome: answeredCallIds.indexOf(options.callId) !== -1 ? 'ok' : 'awaiting',
      detail: 'The stub provider filed canned answers for: ' + (answeredCallIds.join(', ') || 'none') + '.'
    });
  }

  var read = Mind.readResponse(options.runDir, options.callId);
  /* The answer is logged once, with its content, by the mind
   * adapter (mind.js) — no second summary line here. */
  if (read.status === 'ok') {
    return { outcome: 'answered', fields: read.fields, prose: read.prose };
  }
  if (read.status === 'awaiting') {
    return { outcome: 'awaiting' };
  }
  return { outcome: read.status, errors: read.errors };
}

module.exports = {
  issueMindCallAndReadAnswer: issueMindCallAndReadAnswer,
  mindCallFormatInstructions: mindCallFormatInstructions
};
