#!/usr/bin/env node
// compiler/orchestrator/check-all-complete.js
// Fired on every .done signal write (via PostToolUse hook on signals/*.done).
// Checks whether all expected skills have completed.
// When all are done, spawns the Composer agent (Phase 4).

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const signalsDir = path.join(process.cwd(), 'compiler', 'orchestrator', 'signals');
const expectedPath = path.join(signalsDir, 'expected.json');

if (!fs.existsSync(expectedPath)) {
  console.log('[check-all-complete] No expected.json yet. Skipping.');
  process.exit(0);
}

let expectedData;
try {
  expectedData = JSON.parse(fs.readFileSync(expectedPath, 'utf8'));
} catch (e) {
  console.error('[check-all-complete] Failed to parse expected.json:', e.message);
  process.exit(1);
}

const { expected } = expectedData;
const completed = expected.filter(skill =>
  fs.existsSync(path.join(signalsDir, `${skill}.done`))
);
const remaining = expected.filter(skill =>
  !fs.existsSync(path.join(signalsDir, `${skill}.done`))
);

console.log(`[check-all-complete] ${completed.length}/${expected.length} skills complete.`);
if (remaining.length > 0) {
  console.log(`[check-all-complete] Still waiting for: ${remaining.join(', ')}`);
  process.exit(0);
}

console.log('[check-all-complete] All skills complete! Spawning Composer...');

const buildPlanPath = path.join(process.cwd(), 'compiler', 'orchestrator', 'build-plan.json');
const buildPlan = fs.existsSync(buildPlanPath)
  ? JSON.parse(fs.readFileSync(buildPlanPath, 'utf8'))
  : {};

const outputFiles = (buildPlan.outputFiles ?? []).map(f => f.file).join('\n');

const prompt = [
  'Run the Composer agent (Phase 4).',
  'Read compiler/orchestrator/build-plan.json and all generated .tsx files in outputFiles.',
  'Assemble the FSD page component tree:',
  '  - react-app/src/app/router.tsx',
  '  - react-app/src/app/providers.tsx',
  '  - react-app/src/app/index.tsx',
  '  - react-app/src/pages/{PageName}/index.tsx (one per page)',
  'Wire providers: QueryClientProvider, NextUIProvider, RouterProvider,',
  '  Sonner Toaster (if status elements present), NuqsAdapter (if query_params present).',
  'Write compiler/orchestrator/composer.done when all files are written.',
  'Agent definition: compiler/agents/composer.md',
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
  console.log(`[check-all-complete] Composer exited with code ${code}`);
});
