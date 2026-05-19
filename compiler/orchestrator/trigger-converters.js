#!/usr/bin/env node
// compiler/orchestrator/trigger-converters.js
// Fired when build-plan.json is written.
// Reads skills_required, spawns one converter agent per skill in parallel.
// Each agent is given its skill file, registry slice, and build-plan section.

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

// Model assignment per skill
const MODEL_MAP = {
  'skill-charts-xy':   'claude-opus-4-7',
  'skill-charts-bar':  'claude-opus-4-7',
  'skill-charts-spec': 'claude-opus-4-7',
  'skill-data':        'claude-opus-4-7',
  'skill-widgets':     'claude-opus-4-7',
  'skill-connections': 'claude-opus-4-7',
  'skill-data-model':  'claude-opus-4-7',
};
const DEFAULT_MODEL = 'claude-sonnet-4-6';

const buildPlanPath = path.join(process.cwd(), 'compiler', 'orchestrator', 'build-plan.json');

if (!fs.existsSync(buildPlanPath)) {
  console.error('[trigger-converters] build-plan.json not found. Aborting.');
  process.exit(1);
}

let buildPlan;
try {
  buildPlan = JSON.parse(fs.readFileSync(buildPlanPath, 'utf8'));
} catch (e) {
  console.error('[trigger-converters] Failed to parse build-plan.json:', e.message);
  process.exit(1);
}

const skillsRequired = buildPlan.skills_required ?? [];
if (skillsRequired.length === 0) {
  console.log('[trigger-converters] No skills required. Nothing to convert.');
  process.exit(0);
}

// Prepare signals directory — clear previous run's .done files
const signalsDir = path.join(process.cwd(), 'compiler', 'orchestrator', 'signals');
if (!fs.existsSync(signalsDir)) {
  fs.mkdirSync(signalsDir, { recursive: true });
}
fs.readdirSync(signalsDir)
  .filter(f => f.endsWith('.done'))
  .forEach(f => fs.unlinkSync(path.join(signalsDir, f)));

// Write expected signals manifest so check-all-complete.js knows what to wait for
fs.writeFileSync(
  path.join(signalsDir, 'expected.json'),
  JSON.stringify({ expected: skillsRequired, total: skillsRequired.length }, null, 2)
);

console.log(`[trigger-converters] Spawning ${skillsRequired.length} converter agents: ${skillsRequired.join(', ')}`);

skillsRequired.forEach(skill => {
  const model = MODEL_MAP[skill] ?? DEFAULT_MODEL;
  const skillSection = JSON.stringify(buildPlan.skills?.[skill] ?? {}, null, 2);

  const prompt = [
    `Run the Phase 3 converter for skill: ${skill}`,
    `Skill file: compiler/skills/${skill}.md`,
    `Registry slice: compiler/registry/by-skill/${skill}.json`,
    '',
    'Build plan section for this skill:',
    skillSection,
    '',
    'Instructions:',
    `1. Read compiler/skills/${skill}.md for conversion patterns`,
    `2. Read compiler/registry/by-skill/${skill}.json for element details`,
    '3. For each element in the build plan section, generate the TypeScript/React component',
    '4. Write each component to its outputFile path (creating parent directories as needed)',
    `5. Write sentinel: compiler/orchestrator/signals/${skill}.done`,
  ].join('\n');

  const child = spawn('claude', [
    '--model', model,
    '--print',
    prompt,
  ], {
    stdio: 'inherit',
    cwd: process.cwd(),
    detached: true,
  });
  child.unref();

  console.log(`[trigger-converters] Spawned ${skill} (${model})`);
});
