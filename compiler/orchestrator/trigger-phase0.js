#!/usr/bin/env node
// compiler/orchestrator/trigger-phase0.js
// Spawns the Data Model assessment agent (Phase 0) via Claude CLI.
// Clears previous assessment first to prevent stale state.

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const fileArgIndex = args.indexOf('--file');
const changedFile = fileArgIndex !== -1 ? args[fileArgIndex + 1] : 'streamlit/';

console.log('[trigger-phase0] Starting Data Model Assessment...');

const assessmentPath = path.join(process.cwd(), 'compiler', 'orchestrator', 'data-model-assessment.json');
if (fs.existsSync(assessmentPath)) {
  fs.unlinkSync(assessmentPath);
  console.log('[trigger-phase0] Cleared previous data-model-assessment.json');
}

const prompt = [
  'Run skill-data-model assessment for the Streamlit app in streamlit/ directory.',
  `The changed file is: ${changedFile}`,
  'Read all .py files in streamlit/, analyze SQL queries and data sources,',
  'run LCAG feasibility assessment, and write results to compiler/orchestrator/data-model-assessment.json.',
  'Skill file: compiler/skills/skill-data-model.md',
].join('\n');

const child = spawn('claude', [
  '--model', 'claude-opus-4-7',
  '--print',
  prompt,
], {
  stdio: 'inherit',
  cwd: process.cwd(),
});

child.on('exit', (code) => {
  if (code === 0) {
    console.log('[trigger-phase0] Data Model Assessment complete.');
  } else {
    console.error(`[trigger-phase0] Assessment failed with exit code ${code}`);
    process.exit(1);
  }
});
