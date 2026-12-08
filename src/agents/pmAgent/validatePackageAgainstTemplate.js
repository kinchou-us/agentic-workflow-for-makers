/*
 * validatePackageAgainstTemplate.js — Act 1, stage 5: the package
 * template as a machine-checked contract (Decision Log P-004).
 *
 * Before the gate ever sees the package, the machinery checks it
 * mechanically against templates/customer-intent-package-template.md:
 * every numbered section the template requires must be present in
 * the package, under a matching numbered heading, with non-empty
 * content. A missing or empty section is a DRAFTING failure: the
 * package is returned unscored, and the failure names the section.
 *
 * Section matching is by the template's own numbering: a template
 * heading "## 4. Requirements (pain language only)" requires a
 * package heading "## 4. ..." whose title begins with the same
 * first words. Content counts as present when the text between the
 * heading and the next level-2 heading (or the end of the file)
 * holds more than whitespace.
 *
 * Plain node, no dependencies.
 */
'use strict';

var fs = require('node:fs');
var path = require('node:path');

var RunLog = require('../shared/logRunEvent.js');

var STAGE_NAME = 'validatePackageAgainstTemplate';
var AGENT_NAME = 'pm-agent';

/* Extracts the numbered level-2 sections of a Markdown document.
 * Returns [ { number, title, body } ] in document order, where body
 * is the text between the heading and the next level-2 heading. */
function extractNumberedSections(markdownText) {
  var sections = [];
  var lines = markdownText.split('\n');
  var current = null;
  lines.forEach(function (line) {
    var headingMatch = /^##\s+(\d+)\.\s+(.*)$/.exec(line);
    if (headingMatch) {
      current = { number: parseInt(headingMatch[1], 10), title: headingMatch[2].trim(), bodyLines: [] };
      sections.push(current);
      return;
    }
    if (/^##\s+/.test(line)) {
      current = null; /* an unnumbered level-2 heading ends the section */
      return;
    }
    if (current) current.bodyLines.push(line);
  });
  return sections.map(function (section) {
    return { number: section.number, title: section.title, body: section.bodyLines.join('\n') };
  });
}

/* Reduces a section title to its first two words, lowercased — the
 * comparison key for "the same section" between template and
 * package (the template's parenthetical subtitles may differ). */
function sectionTitleKey(title) {
  return title.replace(/\(.*$/, '').trim().toLowerCase().split(/\s+/).slice(0, 2).join(' ');
}

/* Validates a package against the template, mechanically.
 * Returns { passed, missingSections, sectionResults } where
 * missingSections names every required section that is absent or
 * empty, and sectionResults carries one entry per template section:
 * { sectionNumber, sectionTitle, present, nonEmpty }. */
function validatePackageTextAgainstTemplate(packageText, templateText) {
  var templateSections = extractNumberedSections(templateText);
  var packageSections = extractNumberedSections(packageText);

  var sectionResults = [];
  var missingSections = [];

  templateSections.forEach(function (templateSection) {
    var wantedKey = sectionTitleKey(templateSection.title);
    var found = null;
    packageSections.forEach(function (packageSection) {
      if (packageSection.number === templateSection.number && sectionTitleKey(packageSection.title) === wantedKey) {
        found = packageSection;
      }
    });
    var present = found !== null;
    var nonEmpty = present && found.body.trim().length > 0;
    sectionResults.push({
      sectionNumber: templateSection.number,
      sectionTitle: templateSection.title,
      present: present,
      nonEmpty: nonEmpty
    });
    if (!present) {
      missingSections.push('Section ' + templateSection.number + ' (' + templateSection.title + ') is missing from the package');
    } else if (!nonEmpty) {
      missingSections.push('Section ' + templateSection.number + ' (' + templateSection.title + ') is present but empty');
    }
  });

  return {
    passed: missingSections.length === 0,
    missingSections: missingSections,
    sectionResults: sectionResults
  };
}

/* Runs the template-validation stage.
 *   context.runDir, context.projectRoot
 * Reads <runDir>/customer-intent-package.md, writes
 * template-validation.json and template-validation.md.
 * Returns { outcome: 'valid' | 'drafting-failure', validation }. */
function runValidatePackageAgainstTemplateStage(context) {
  var resultPath = path.join(context.runDir, 'template-validation.json');
  if (fs.existsSync(resultPath)) {
    var existing = JSON.parse(fs.readFileSync(resultPath, 'utf8'));
    RunLog.logRunEvent(context.runDir, {
      agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-skipped',
      inputs: [resultPath], outputs: [existing.passed ? 'valid' : 'drafting-failure'], outcome: 'skipped',
      detail: 'Template validation already filed: ' + (existing.passed ? 'the package carries every required section.' : 'drafting failure — ' + existing.missingSections.join('; '))
    });
    return { outcome: existing.passed ? 'valid' : 'drafting-failure', validation: existing };
  }

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-started',
    inputs: ['customer-intent-package.md', 'templates/customer-intent-package-template.md'], outputs: [],
    outcome: 'ok', detail: 'Checking the drafted package against the package template, section by section.'
  });

  var packageText = fs.readFileSync(path.join(context.runDir, 'customer-intent-package.md'), 'utf8');
  var templateText = fs.readFileSync(path.join(context.projectRoot, 'templates', 'customer-intent-package-template.md'), 'utf8');
  var validation = validatePackageTextAgainstTemplate(packageText, templateText);

  fs.writeFileSync(resultPath, JSON.stringify(validation, null, 2) + '\n');
  var reportLines = ['# Template Validation', ''];
  if (validation.passed) {
    reportLines.push('The package carries every section the template requires, each with content. It proceeds to the gate.');
  } else {
    reportLines.push('**Drafting failure — the package is returned unscored.** Missing or empty:');
    validation.missingSections.forEach(function (missing) { reportLines.push('- ' + missing); });
  }
  reportLines.push('');
  fs.writeFileSync(path.join(context.runDir, 'template-validation.md'), reportLines.join('\n'));

  RunLog.logRunEvent(context.runDir, {
    agent: AGENT_NAME, stage: STAGE_NAME, event: 'stage-completed',
    inputs: ['customer-intent-package.md'], outputs: [resultPath],
    outcome: validation.passed ? 'valid' : 'drafting-failure',
    detail: validation.passed
      ? 'Template validation passed: all ' + validation.sectionResults.length + ' required sections present and non-empty.'
      : 'Template validation failed (drafting failure, returned unscored): ' + validation.missingSections.join('; ')
  });

  return { outcome: validation.passed ? 'valid' : 'drafting-failure', validation: validation };
}

module.exports = {
  extractNumberedSections: extractNumberedSections,
  sectionTitleKey: sectionTitleKey,
  validatePackageTextAgainstTemplate: validatePackageTextAgainstTemplate,
  runValidatePackageAgainstTemplateStage: runValidatePackageAgainstTemplateStage
};
