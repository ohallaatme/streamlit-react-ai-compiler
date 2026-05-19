#!/usr/bin/env node
// compiler/orchestrator/trigger-analyzer.js
// Fired when data-model-assessment.json is written.
// Checks feasibility — halts if failed, otherwise spawns Analyzer agent (Phase 1).

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const assessmentPath = path.join(process.cwd(), 'compiler', 'orchestrator', 'data-model-assessment.json');

if (!fs.existsSync(assessmentPath)) {
  console.error('[trigger-analyzer] data-model-assessment.json not found. Aborting.');
  process.exit(1);
}

let assessment;
try {
  assessment = JSON.parse(fs.readFileSync(assessmentPath, 'utf8'));
} catch (e) {
  console.error('[trigger-analyzer] Failed to parse data-model-assessment.json:', e.message);
  process.exit(1);
}

if (assessment.halted) {
  console.error('[trigger-analyzer] Pipeline HALTED by data model assessment.');
  console.error('[trigger-analyzer] Feasibility:', assessment.overallFeasibility);
  if (assessment.recommendations?.length) {
    console.error('[trigger-analyzer] Recommendations:');
    assessment.recommendations.forEach(r => console.error(`  - ${r}`));
  }
  process.exit(0);
}

console.log(`[trigger-analyzer] Feasibility: ${assessment.overallFeasibility}. Spawning Analyzer...`);

const prompt = [
  'Run the Analyzer agent (Phase 1).',
  'Read compiler/orchestrator/data-model-assessment.json and all .py files in streamlit/.',
  'Parse all st.* calls, extract props and SQL queries.',
  'Write results to compiler/orchestrator/conversion-manifest.json.',
  'Agent definition: compiler/agents/analyzer.md',
].join('\n');

const child = spawn('claude', [
  '--model', 'claude-sonnet-4-6',
  '--print',
  prompt,
], {
  stdio: 'inherit',
  cwd: process.cwd(),
});

child.on('exit', (code) => {
  console.log(`[trigger-analyzer] Analyzer exited with code ${code}`);
});
