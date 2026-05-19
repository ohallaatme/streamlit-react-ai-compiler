#!/usr/bin/env node
// compiler/orchestrator/trigger-planner.js
// Fired when conversion-manifest.json is written.
// Spawns Planner agent (Phase 2) to produce build-plan.json.

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const manifestPath = path.join(process.cwd(), 'compiler', 'orchestrator', 'conversion-manifest.json');

if (!fs.existsSync(manifestPath)) {
  console.error('[trigger-planner] conversion-manifest.json not found. Aborting.');
  process.exit(1);
}

let manifest;
try {
  manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
} catch (e) {
  console.error('[trigger-planner] Failed to parse conversion-manifest.json:', e.message);
  process.exit(1);
}

// Don't proceed if Analyzer halted due to data model failure
if (manifest.halted) {
  console.log('[trigger-planner] Manifest marked halted. Skipping Planner.');
  process.exit(0);
}

const elementCount = manifest.pages?.reduce((sum, p) => sum + (p.elements?.length ?? 0), 0) ?? 0;
console.log(`[trigger-planner] Manifest found: ${manifest.pages?.length ?? 0} pages, ${elementCount} elements. Spawning Planner...`);

const prompt = [
  'Run the Planner agent (Phase 2).',
  'Read compiler/orchestrator/conversion-manifest.json and compiler/registry/by-element.json.',
  'Group elements by skill, resolve templates and FSD layers, assign output file paths.',
  'Write compiler/orchestrator/build-plan.json.',
  'Agent definition: compiler/agents/planner.md',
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
  console.log(`[trigger-planner] Planner exited with code ${code}`);
});
