#!/usr/bin/env node
// compiler/orchestrator/report-ts-error.js
// Reads piped tsc output from stdin, parses errors,
// maps them to originating skills via build-plan.json,
// and appends results to compiler/orchestrator/validation-report.json.

const fs = require('fs');
const path = require('path');
const readline = require('readline');

const rl = readline.createInterface({ input: process.stdin });
const errors = [];

// tsc error format: path/to/file.tsx(line,col): error TScode: message
const TSC_ERROR_RE = /^(.+?)\((\d+),(\d+)\):\s+error\s+(TS\d+):\s+(.+)$/;

rl.on('line', (line) => {
  const match = line.match(TSC_ERROR_RE);
  if (match) {
    errors.push({
      file: match[1].replace(/\\/g, '/'),
      line: parseInt(match[2], 10),
      col: parseInt(match[3], 10),
      code: match[4],
      message: match[5].trim(),
    });
  }
});

rl.on('close', () => {
  if (errors.length === 0) {
    console.log('[report-ts-error] No TypeScript errors detected.');
    return;
  }

  const reportPath = path.join(process.cwd(), 'compiler', 'orchestrator', 'validation-report.json');
  const buildPlanPath = path.join(process.cwd(), 'compiler', 'orchestrator', 'build-plan.json');

  // Build file → skill/elementId lookup from build-plan
  const fileToSkill = {};
  if (fs.existsSync(buildPlanPath)) {
    try {
      const buildPlan = JSON.parse(fs.readFileSync(buildPlanPath, 'utf8'));
      (buildPlan.outputFiles ?? []).forEach(({ file, skill, elementId }) => {
        fileToSkill[file.replace(/\\/g, '/')] = { skill, elementId };
      });
    } catch (e) {
      console.error('[report-ts-error] Could not parse build-plan.json:', e.message);
    }
  }

  // Group errors by skill
  const errorsBySkill = {};
  errors.forEach(err => {
    const mapping = fileToSkill[err.file] ?? { skill: 'UNKNOWN', elementId: null };
    const skill = mapping.skill;
    if (!errorsBySkill[skill]) {
      errorsBySkill[skill] = { errors: [], reRunInstruction: '' };
    }
    errorsBySkill[skill].errors.push({ ...err, elementId: mapping.elementId });
  });

  // Build re-run instructions
  Object.entries(errorsBySkill).forEach(([skill, data]) => {
    const elementIds = [...new Set(data.errors.map(e => e.elementId).filter(Boolean))];
    const errorCodes = [...new Set(data.errors.map(e => e.code))];
    data.reRunInstruction = elementIds.length > 0
      ? `Re-run ${skill} converter for elements: ${elementIds.join(', ')}. Errors: ${errorCodes.join(', ')} (${data.errors.length} total).`
      : `${skill} has ${data.errors.length} TypeScript error(s): ${errorCodes.join(', ')}.`;
  });

  const report = {
    passed: false,
    totalErrors: errors.length,
    errorsBySkill,
    generatedAt: new Date().toISOString(),
  };

  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(`[report-ts-error] Wrote ${errors.length} error(s) to validation-report.json`);
  process.exit(errors.length > 0 ? 1 : 0);
});
