/*
 * draftCustomerIntentPackage.js — Act 1, stage 4: the drafting run.
 *
 * Implements IntentGate Standard v1.2, "The roles" (drafting run)
 * and "The evidence freeze": the package is drafted in a run whose
 * only inputs are the frozen evidence and the templates — never the
 * discovery stage's working memory.
 *
 * The drafting is a mind call (schema 'freeform'): the prompt is the
 * drafting-run prompt file, the package template, and the frozen
 * evidence. The answer's prose IS the package; its json block labels
 * the artifact and declares the problem in one line (the pre-gate
 * machinery compares the seats' top problems against that line).
 * The machinery writes the prose to <runDir>/customer-intent-package.md.
 *
 * Plain node, no dependencies.
 */
'use strict';

var fs = require('node:fs');
var path = require('node:path');

var RunLog = require('../shared/logRunEvent.js');
var MindCall = require('../shared/issueMindCallAndReadAnswer.js');
var Freeze = require('./freezeEvidenceAndJudgeReadiness.js');

var STAGE_NAME = 'draftCustomerIntentPackage';
var AGENT_NAME = 'pm-agent';
var CALL_ID = 'drafting';

/* Assembles the drafting prompt: the drafting-run prompt file, the
 * customer intent package template, the frozen evidence, and the
 * answer-shape footer. Returns the prompt text. */
function assembleDraftingPrompt(projectRoot, frozenEvidenceText) {
  var draftingPrompt = fs.readFileSync(path.join(projectRoot, 'prompts', 'drafting-run.md'), 'utf8');
  var packageTemplate = fs.readFileSync(path.join(projectRoot, 'templates', 'customer-intent-package-template.md'), 'utf8');
  var parts = [
    draftingPrompt.trim(),
    '',
    '---',
    '## The customer intent package template (fill every section)',
    '',
    packageTemplate.trim(),
    '',
    '---',
    '## The frozen customer evidence (your only factual input)',
    '',
    frozenEvidenceText,
    MindCall.mindCallFormatInstructions('freeform', [
      '- "artifact": the string "customer-intent-package"',
      '- "package_version": the package version number you are drafting',
      '- "declared_problem": your declared top problem in ONE line, stated by sufferer, painful moment, and underlying cause — the panel\'s pre-gate compares its own top problems against this line'
    ]),
    '',
    'The customer intent package itself is your prose: write the complete package as Markdown OUTSIDE the json block, following the template section by section.'
  ];
  return parts.join('\n');
}

/* Runs the drafting stage.
 *   context.runDir, context.projectRoot, context.mindMode,
 *   context.stubFixtureDir
 * Returns { outcome: 'drafted', packagePath } on success, or the
 * mind-call outcome object ({ outcome: 'awaiting' | 'invalid' |
 * 'failed', ... }) when no valid answer is filed.
 * Skips (idempotently) when the package file already exists. */
function runDraftCustomerIntentPackageStage(context) {
  var packagePath = path.join(context.runDir, 'customer-intent-package.md');
  if (fs.existsSync(packagePath)) {
    RunLog.logRunEvent(context.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-skipped',
      inputs: [packagePath], outputs: [], outcome: 'skipped',
      detail: 'The customer intent package is already drafted and filed.'
    });
    return { outcome: 'drafted', packagePath: packagePath };
  }

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-started',
    inputs: ['prompts/drafting-run.md', 'templates/customer-intent-package-template.md', 'frozen-evidence/'],
    outputs: [], outcome: 'ok',
    detail: 'Drafting the customer intent package from the frozen evidence only.'
  });

  var frozenEvidenceText = Freeze.readFrozenEvidenceText(context.runDir);
  var promptText = assembleDraftingPrompt(context.projectRoot, frozenEvidenceText);
  var answer = MindCall.issueMindCallAndReadAnswer({
    runDir: context.runDir,
    callId: CALL_ID,
    promptText: promptText,
    schemaName: 'freeform',
    mindMode: context.mindMode,
    stubFixtureDir: context.stubFixtureDir,
    agent: AGENT_NAME,
    stage: STAGE_NAME
  });

  if (answer.outcome !== 'answered') return answer;

  fs.writeFileSync(packagePath, answer.prose + '\n');
  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-completed',
    inputs: ['mind-calls/' + CALL_ID + '.response.md'], outputs: [packagePath],
    outcome: 'drafted',
    detail: 'Customer intent package drafted and filed (' + answer.prose.length + ' characters of package prose).'
  });
  return { outcome: 'drafted', packagePath: packagePath };
}

module.exports = {
  assembleDraftingPrompt: assembleDraftingPrompt,
  runDraftCustomerIntentPackageStage: runDraftCustomerIntentPackageStage
};
