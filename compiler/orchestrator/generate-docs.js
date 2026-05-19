#!/usr/bin/env node
// compiler/orchestrator/generate-docs.js
// Regenerates the Streamlit→Skill mapping table in README.md
// when compiler/registry/by-element.json is updated.
// Looks for <!-- ELEMENT-MAPPING-START --> and <!-- ELEMENT-MAPPING-END --> markers.

const fs = require('fs');
const path = require('path');

const registryPath = path.join(process.cwd(), 'compiler', 'registry', 'by-element.json');
const readmePath = path.join(process.cwd(), 'README.md');

if (!fs.existsSync(registryPath)) {
  console.error('[generate-docs] by-element.json not found. Skipping.');
  process.exit(0);
}

if (!fs.existsSync(readmePath)) {
  console.error('[generate-docs] README.md not found. Skipping.');
  process.exit(0);
}

let registry;
try {
  registry = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
} catch (e) {
  console.error('[generate-docs] Failed to parse by-element.json:', e.message);
  process.exit(1);
}

// Group elements by skill, preserving order
const SKILL_ORDER = [
  'skill-text', 'skill-data', 'skill-widgets', 'skill-media', 'skill-layout',
  'skill-chat', 'skill-status', 'skill-state', 'skill-connections',
  'skill-charts-xy', 'skill-charts-bar', 'skill-charts-scatter',
  'skill-charts-radial', 'skill-charts-geo', 'skill-charts-network', 'skill-charts-spec',
  'skill-data-model',
];

const bySkill = {};
for (const [element, config] of Object.entries(registry)) {
  const skill = config.skill;
  if (!bySkill[skill]) bySkill[skill] = [];
  bySkill[skill].push({ element, ...config });
}

let table = '| Streamlit Element | Skill | FSD Layer | React Target |\n';
table += '|---|---|---|---|\n';

SKILL_ORDER.forEach(skill => {
  if (!bySkill[skill]) return;
  bySkill[skill].forEach(({ element, fsdLayer, reactTarget }) => {
    const target = (reactTarget ?? '').replace(/\|/g, '\\|');
    table += `| \`${element}\` | ${skill} | ${fsdLayer} | ${target} |\n`;
  });
});

// Also regenerate each by-skill/*.json slice to stay in sync
const bySkillDir = path.join(process.cwd(), 'compiler', 'registry', 'by-skill');
if (fs.existsSync(bySkillDir)) {
  for (const [skill, elements] of Object.entries(bySkill)) {
    const slicePath = path.join(bySkillDir, `${skill}.json`);
    if (fs.existsSync(slicePath)) {
      const existing = JSON.parse(fs.readFileSync(slicePath, 'utf8'));
      // Merge: update elements block, preserve sharedContext
      existing.elements = Object.fromEntries(
        elements.map(({ element, fsdLayer, template, reactTarget, category, tags }) => [
          element,
          { fsdLayer, template, reactTarget, category, tags },
        ])
      );
      fs.writeFileSync(slicePath, JSON.stringify(existing, null, 2));
    }
  }
  console.log('[generate-docs] by-skill/*.json slices refreshed.');
}

// Replace table section in README
const readme = fs.readFileSync(readmePath, 'utf8');
const startMarker = '<!-- ELEMENT-MAPPING-START -->';
const endMarker = '<!-- ELEMENT-MAPPING-END -->';

if (readme.includes(startMarker) && readme.includes(endMarker)) {
  const newReadme = readme.replace(
    new RegExp(`${startMarker}[\\s\\S]*?${endMarker}`),
    `${startMarker}\n${table}\n${endMarker}`
  );
  fs.writeFileSync(readmePath, newReadme);
  console.log('[generate-docs] README mapping table updated.');
} else {
  console.log('[generate-docs] README markers not found. Skipping table update.');
  console.log('[generate-docs] Add <!-- ELEMENT-MAPPING-START --> and <!-- ELEMENT-MAPPING-END --> to README.md to enable auto-sync.');
}
