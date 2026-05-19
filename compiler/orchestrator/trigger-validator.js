#!/usr/bin/env node
// compiler/orchestrator/trigger-validator.js
// Fired when compiler/orchestrator/composer.done is written.
// Spawns the Validator agent (Phase 5) to run tsc and produce validation-report.json.

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const composerDone = path.join(process.cwd(), 'compiler', 'orchestrator', 'composer.done');

if (!fs.existsSync(composerDone)) {
  console.error('[trigger-validator] composer.done not found. Aborting.');
  process.exit(1);
}

console.log('[trigger-validator] Composer done. Spawning Validator...');

const prompt = [
  'Run the Validator agent (Phase 5).',
  'Run: npx tsc --noEmit --project react-app/tsconfig.json',
  'Parse TypeScript errors from the output.',
  'Map each error to its originating skill using compiler/orchestrator/build-plan.json outputFiles.',
  'Write compiler/orchestrator/validation-report.json with:',
  '  - passed: boolean',
  '  - totalErrors: number',
  '  - errorsBySkill: { [skill]: { errors: [...], reRunInstruction: string } }',
  'Agent definition: compiler/agents/validator.md',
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
  console.log(`[trigger-validator] Validator exited with code ${code}`);
});
