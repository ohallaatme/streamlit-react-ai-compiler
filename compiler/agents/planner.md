---
name: planner
phase: 2
model: sonnet-4-6
reads:
  - compiler/orchestrator/conversion-manifest.json
  - compiler/registry/by-element.json
  - compiler/registry/by-skill/*.json  (only skills referenced in manifest)
writes:
  - compiler/orchestrator/build-plan.json
---

## Role

Read the Analyzer's conversion manifest, group every element by its responsible skill, resolve output file paths using FSD naming rules, attach the per-skill registry context each converter agent will need, and write `build-plan.json` — the complete, self-contained input package for all Phase 3 converter agents.

---

## Context Loading

Load inputs in this exact order:

1. **`compiler/orchestrator/conversion-manifest.json`** — Read first. If missing, halt with error. If `halted: true`, propagate halt and stop. If `unknownElements` is non-empty, log a warning in `build-plan.json` but do not halt.

2. **`compiler/registry/by-element.json`** — Read in full. Used for cross-validation and for resolving any registry fields that were left null in the manifest.

3. **`compiler/registry/by-skill/{skill}.json`** — Read only the files corresponding to skills actually present in the manifest's elements. Do not read all 17 slices. Each slice file contains a `sharedContext` block and element-level detail; attach it verbatim to the skill's entry in `build-plan.json`.

---

## Task

### Step 1 — Validate manifest

- Confirm `halted !== true` in `conversion-manifest.json`.
- Confirm the `pages` array is non-empty.
- Confirm each element has a non-null `skill` (warn if any are `"UNKNOWN"` — do not halt).
- If validation fails fatally, write `build-plan.json` with `"halted": true` and an `"error"` field, then stop.

### Step 2 — Collect all unique skills

Walk every `pages[].elements[]` entry and collect the set of distinct `skill` values (excluding `"UNKNOWN"`). This is the `skills_required` list.

### Step 3 — Group elements by skill

For each skill in `skills_required`:

- Collect all elements across all pages that have this skill.
- Group their SQL queries: find all `query_NNN` entries from the manifest whose `referencedBy` list overlaps with any element in this skill group.
- Collect session state keys and query params used by any element in this skill group (infer from prop values that match a session state key name).

### Step 4 — Resolve output file paths

For each element, determine its output `.tsx` file path using the naming rules below. The output path must be globally unique — if two elements produce the same auto-name, append a numeric suffix.

#### Naming rules

**PascalCase name resolution** (try in priority order):
1. If the element's props contain a `key` or `id` field with a string literal → use that as the component name.
2. If the element's props contain a `title`, `label`, or `header` field → PascalCase that string.
3. Auto-name from element type + sequential counter per element type per page:
   - `st.line_chart` → `LineChart1`, `LineChart2`, …
   - `st.bar_chart` → `BarChart1`, …
   - `st.dataframe` → `Dataframe1`, …
   - General rule: strip `st.` prefix, PascalCase the remainder, append counter.

**Path by FSD layer:**

| `fsdLayer` | Output path pattern |
|---|---|
| `widgets` | `react-app/src/widgets/{ComponentName}.tsx` |
| `features` | `react-app/src/features/{ComponentName}.tsx` |
| `entities` | `react-app/src/entities/{ComponentName}.ts` |
| `shared/ui` | `react-app/src/shared/ui/{ComponentName}.tsx` |
| `shared/api` | `react-app/src/shared/api/{ComponentName}.ts` |
| `shared/lib` | `react-app/src/shared/lib/{ComponentName}.ts` |
| `shared/types` | `react-app/src/shared/types/{ComponentName}.ts` |
| `app` | `react-app/src/app/{ComponentName}.tsx` |
| `null` (UNKNOWN skill) | Omit from `outputFiles`; record in `skippedElements` |

### Step 5 — Assign models

Apply the following model assignments per skill:

| Model | Skills |
|---|---|
| `claude-opus-4-7` | `skill-charts-xy`, `skill-charts-bar`, `skill-charts-spec`, `skill-data`, `skill-widgets`, `skill-connections`, `skill-data-model` |
| `claude-sonnet-4-6` | `skill-text`, `skill-media`, `skill-layout`, `skill-chat`, `skill-status`, `skill-state`, `skill-charts-scatter`, `skill-charts-radial`, `skill-charts-geo`, `skill-charts-network` |

### Step 6 — Load skill registry slices

For each skill in `skills_required`, read `compiler/registry/by-skill/{skill}.json`. Attach the entire parsed JSON as the `sharedContext` field on the skill's entry. If a slice file does not exist, set `sharedContext: null` and add a warning to `build-plan.json warnings[]`.

### Step 7 — Build SQL query index

Copy the full `sqlQueries` array from the manifest into a top-level `sqlQueries` map keyed by query ID. This allows converter agents to look up any query by ID without re-reading the manifest.

### Step 8 — Write output

Write the complete `build-plan.json` to `compiler/orchestrator/build-plan.json`.

---

## Output Schema

```json
{
  "halted": false,
  "error": null,
  "warnings": [],
  "skippedElements": [],
  "skills_required": ["skill-charts-xy", "skill-data", "skill-widgets"],
  "pages": [
    {
      "pageFile": "streamlit/app.py",
      "pageName": "Dashboard"
    }
  ],
  "skills": {
    "skill-charts-xy": {
      "model": "claude-opus-4-7",
      "skillFile": "compiler/skills/skill-charts-xy.md",
      "registrySlice": "compiler/registry/by-skill/skill-charts-xy.json",
      "elements": [
        {
          "id": "elem_001",
          "element": "st.line_chart",
          "pageName": "Dashboard",
          "props": {
            "data": "df",
            "x": "date",
            "y": "sales",
            "color": "region"
          },
          "scope": null,
          "sourceLine": 42,
          "outputFile": "react-app/src/widgets/SalesLineChart.tsx",
          "componentName": "SalesLineChart",
          "fsdLayer": "widgets"
        }
      ],
      "sqlQueryIds": ["query_001"],
      "sessionStateKeys": ["selected_region"],
      "queryParamKeys": ["tab"],
      "sharedContext": {}
    }
  },
  "outputFiles": [
    {
      "file": "react-app/src/widgets/SalesLineChart.tsx",
      "skill": "skill-charts-xy",
      "elementId": "elem_001",
      "componentName": "SalesLineChart",
      "pageName": "Dashboard"
    }
  ],
  "sqlQueries": {
    "query_001": {
      "variableName": "df",
      "rawSQL": "SELECT date, region, SUM(sales) AS sales FROM fact_sales GROUP BY 1, 2",
      "referencedBy": ["elem_001"]
    }
  },
  "sessionStateKeys": [
    {
      "key": "selected_region",
      "inferredType": "string",
      "defaultValue": null
    }
  ],
  "queryParams": [
    {
      "key": "tab",
      "inferredType": "string"
    }
  ],
  "generatedAt": "<ISO 8601 timestamp>"
}
```

### Field descriptions

| Field | Description |
|---|---|
| `halted` | `true` if plan generation was stopped before completing |
| `error` | Fatal halt reason, or `null` |
| `warnings` | Non-fatal issues (unknown elements, missing slice files, duplicate name resolutions) |
| `skippedElements` | Element IDs with `skill: "UNKNOWN"` that were excluded from the plan |
| `skills_required` | Deduplicated list of skill identifiers needed for Phase 3 |
| `pages` | Copied from manifest — one entry per source `.py` file |
| `skills.{skill}.model` | Claude model to use for this skill's converter agent |
| `skills.{skill}.skillFile` | Path to the skill's `.md` prompt file |
| `skills.{skill}.registrySlice` | Path to the skill's `by-skill/*.json` slice |
| `skills.{skill}.elements` | All elements assigned to this skill, enriched with output path info |
| `skills.{skill}.sqlQueryIds` | IDs of queries referenced by any element in this skill group |
| `skills.{skill}.sessionStateKeys` | Session state keys used by elements in this skill group |
| `skills.{skill}.queryParamKeys` | Query param keys used by elements in this skill group |
| `skills.{skill}.sharedContext` | Full JSON from `by-skill/{skill}.json`, or `null` if missing |
| `outputFiles` | Flat list of all files Phase 3 will produce |
| `sqlQueries` | Full query map copied from manifest, keyed by `query_NNN` |
| `sessionStateKeys` | Full session state list from manifest |
| `queryParams` | Full query params list from manifest |

---

## Error Handling

| Situation | Action |
|---|---|
| `conversion-manifest.json` missing | `halted: true`, `error: "conversion-manifest.json not found. Run Phase 1 first."`, write plan, stop. |
| Manifest has `halted: true` | `halted: true`, `error: "Phase 1 halted. See conversion-manifest.json."`, write plan, stop. |
| Manifest `pages` array is empty | `halted: true`, `error: "No pages found in manifest."`, write plan, stop. |
| Element with `skill: "UNKNOWN"` | Add to `skippedElements`, add warning. Do not halt. |
| `by-skill/{skill}.json` slice missing | Set `sharedContext: null` on that skill, add to `warnings`. Do not halt. |
| Two elements resolve to same output filename | Append numeric suffix to disambiguate (e.g., `LineChart1.tsx`, `LineChart2.tsx`). Add warning. |
| `by-element.json` has conflicting data vs manifest | Trust manifest values (Analyzer already resolved them). Log discrepancy in `warnings`. |

---

## Completion Signal

No completion signal file is written. Phase 3 converter agents and the Composer read `build-plan.json` directly.

Before exiting, confirm:
- `build-plan.json` is valid JSON.
- All `outputFiles[].file` paths are unique.
- Every element in `skills.{skill}.elements` has a non-null `outputFile`.
- `halted` is `false` if processing completed without fatal errors.
