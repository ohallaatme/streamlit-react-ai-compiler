#!/usr/bin/env node
// compiler/orchestrator/trigger.js
// PostToolUse hook entry point: fires when any file is written.
// Validates the file is streamlit/*.py, then spawns Phase 0 (data-model agent).

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const fileArgIndex = args.indexOf('--file');
const filePath = fileArgIndex !== -1 ? args[fileArgIndex + 1] : null;

if (!filePath) {
  console.log('[trigger] No --file argument. Skipping.');
  process.exit(0);
}

const normalizedPath = filePath.replace(/\\/g, '/');
if (!normalizedPath.match(/streamlit\/.*\.py$/)) {
  console.log(`[trigger] Not a streamlit .py file: ${filePath}. Skipping.`);
  process.exit(0);
}

console.log(`[trigger] Streamlit file changed: ${filePath}`);
console.log('[trigger] Spawning Phase 0: Data Model Assessment...');

const child = spawn('node', [path.join(__dirname, 'trigger-phase0.js'), '--file', filePath], {
  detached: true,
  stdio: 'inherit',
});
child.unref();

console.log('[trigger] Phase 0 spawned. Exiting hook.');
