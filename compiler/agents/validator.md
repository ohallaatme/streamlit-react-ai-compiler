---
name: validator
phase: 5
model: sonnet-4-6
reads:
  - compiler/orchestrator/build-plan.json
  - compiler/orchestrator/composer.done
  - react-app/src/**/*.tsx  (for static analysis)
  - react-app/src/**/*.ts
writes:
  - compiler/orchestrator/validation-report.json
---

## Role

Run TypeScript type checking against all generated React source files, parse every compiler error, map each error back to its originating skill and element ID using the build plan, and write `validation-report.json` with a per-skill breakdown and targeted re-run instructions that the Orchestrator can act on directly.

---

## Context Loading

Load inputs in this exact order:

1. **`compiler/orchestrator/composer.done`** — Read first to confirm Phase 4 completed. If this file is missing or does not contain `completedAt`, the Composer did not finish. Write `validation-report.json` with `passed: false`, `error: "composer.done not found — Phase 4 incomplete"`, and stop.

2. **`compiler/orchestrator/build-plan.json`** — Read to get the complete `outputFiles` list and `skills` map. This is the lookup table used to map error file paths back to their skill and element ID. If missing or `halted: true`, halt with an error in the report.

3. **Run TypeScript type checking** — Execute:
   ```
   npx tsc --noEmit --project react-app/tsconfig.json 2>&1
   ```
   Capture all stdout and stderr as a single text blob. If `tsc` is not available or the command fails to start (not a type error — a system error), record it as a `systemError` in the report and stop.

4. **Read `react-app/src/**/*.tsx` and `react-app/src/**/*.ts`** — Only read specific files that tsc reported errors in. Do not read all generated files upfront.

---

## Task

### Step 1 — Confirm prerequisites

- `composer.done` exists and has `completedAt` set.
- `build-plan.json` exists and `halted !== true`.
- If either check fails, write the report with `passed: false` and the appropriate error, then stop.

### Step 2 — Run `tsc` and capture output

Execute `npx tsc --noEmit --project react-app/tsconfig.json 2>&1`.

Possible outcomes:
- **Exit code 0, no output** — No errors. Go to Step 6 (clean path).
- **Exit code 1 or 2, output present** — Parse errors. Go to Step 3.
- **Command not found / system failure** — Record as `systemError`. Go to Step 7.

### Step 3 — Parse tsc output

The tsc error format is:
```
{filepath}({line},{col}): error {code}: {message}
```

Examples:
```
react-app/src/widgets/SalesLineChart.tsx(42,15): error TS2345: Argument of type 'string' is not assignable to parameter of type 'number'.
react-app/src/features/RegionFilter.tsx(18,7): error TS2304: Cannot find name 'useStore'.
```

For each line matching this pattern, extract:

| Field | Source | Notes |
|---|---|---|
| `file` | The filepath segment | Normalize to forward slashes |
| `line` | First number in parentheses | Integer |
| `col` | Second number in parentheses | Integer |
| `code` | The `TS####` token | String including `"TS"` prefix |
| `message` | Everything after `{code}: ` | Full message, may span continuation lines |

**Multi-line messages:** tsc sometimes emits continuation lines without a filepath prefix. Append them to the previous error's message separated by `\n`. A new error begins only when a line matches the `{filepath}({line},{col}):` pattern.

**Info lines:** tsc may emit lines starting with whitespace or lines like `Found N error(s) in N file(s).` — ignore these.

### Step 4 — Map errors to skills and elements

For each parsed error, look up `error.file` in `build-plan.json outputFiles`:

```
outputFiles[i].file  →  matches error.file  →  get outputFiles[i].skill, outputFiles[i].elementId, outputFiles[i].componentName
```

Path comparison: normalize both sides to forward slashes and compare. The `outputFiles[].file` entries use the format `react-app/src/...` — match exactly.

**If the error file is NOT in `outputFiles`** — it is a Composer-generated file (`app/`, `pages/`). Assign `skill: "composer"`, `elementId: null`.

**If the error file is completely unrecognized** — assign `skill: "unknown"`, `elementId: null`.

### Step 5 — Build per-skill error groups

Group all errors by `skill`. For each skill group, generate a `reRunInstruction` string:

#### `reRunInstruction` format

```
Re-run {skill} converter for element(s): {elementId list}. 
Error summary: {N} TypeScript error(s) — {most frequent error codes}.
Highest priority: {code} at {file}:{line} — {message truncated to 120 chars}.
Suggested fix: {one-sentence diagnosis based on error code}.
```

#### Common error code diagnoses

| Code | Suggested fix |
|---|---|
| `TS2345` | Type mismatch on a prop or function argument. Check data types returned from the LCAG query hook against the component's prop interface. |
| `TS2304` | Identifier not found. Likely a missing import or misspelled hook/component name. |
| `TS2307` | Module not found. Check import path — may be a missing package or wrong relative path. |
| `TS2339` | Property does not exist on type. Check the TypeScript interface for the data type or component props. |
| `TS2740` | Missing properties in object literal. The component props interface expects more fields than were passed. |
| `TS7006` | Parameter implicitly has 'any' type. Add an explicit TypeScript type annotation. |
| `TS2554` | Wrong number of arguments. Check the function signature in the skill's output. |
| `TS18048` | Value is possibly undefined. Add null check or use optional chaining. |
| (other) | Review tsc message and the generated file at the reported line for context. |

#### Composer-specific errors

If `skill: "composer"` errors are found:
- These are in `app/` or `pages/` files generated by the Composer.
- `reRunInstruction`: `"Re-run Composer phase. Error in Composer-generated file {file}:{line} — {message}."`

### Step 6 — Handle clean pass

If `tsc` exited with code 0 and emitted no error lines:

```json
{
  "passed": true,
  "totalErrors": 0,
  "errorsBySkill": {},
  "systemError": null,
  "buildPlan": "compiler/orchestrator/build-plan.json",
  "generatedAt": "<ISO 8601 timestamp>"
}
```

### Step 7 — Write `validation-report.json`

Write to `compiler/orchestrator/validation-report.json`.

---

## Output Schema

### Passing report

```json
{
  "passed": true,
  "totalErrors": 0,
  "errorsBySkill": {},
  "systemError": null,
  "buildPlan": "compiler/orchestrator/build-plan.json",
  "generatedAt": "<ISO 8601 timestamp>"
}
```

### Failing report

```json
{
  "passed": false,
  "totalErrors": 5,
  "systemError": null,
  "errorsBySkill": {
    "skill-charts-xy": {
      "errorCount": 3,
      "affectedFiles": [
        "react-app/src/widgets/SalesLineChart.tsx"
      ],
      "errors": [
        {
          "file": "react-app/src/widgets/SalesLineChart.tsx",
          "line": 42,
          "col": 15,
          "code": "TS2345",
          "message": "Argument of type 'string' is not assignable to parameter of type 'number'.",
          "elementId": "elem_001",
          "componentName": "SalesLineChart"
        }
      ],
      "reRunInstruction": "Re-run skill-charts-xy converter for element(s): elem_001. Error summary: 3 TypeScript error(s) — TS2345 (x2), TS7006 (x1). Highest priority: TS2345 at react-app/src/widgets/SalesLineChart.tsx:42 — Argument of type 'string' is not assig... Suggested fix: Type mismatch on a prop or function argument. Check data types returned from the LCAG query hook against the component's prop interface."
    },
    "composer": {
      "errorCount": 2,
      "affectedFiles": [
        "react-app/src/pages/Dashboard/index.tsx"
      ],
      "errors": [
        {
          "file": "react-app/src/pages/Dashboard/index.tsx",
          "line": 8,
          "col": 10,
          "code": "TS2307",
          "message": "Cannot find module '../../widgets/SalesLineChart' or its corresponding type declarations.",
          "elementId": null,
          "componentName": null
        }
      ],
      "reRunInstruction": "Re-run Composer phase. Error in Composer-generated file react-app/src/pages/Dashboard/index.tsx:8 — Cannot find module '../../widgets/SalesLineChart'."
    }
  },
  "buildPlan": "compiler/orchestrator/build-plan.json",
  "generatedAt": "<ISO 8601 timestamp>"
}
```

### System error report

```json
{
  "passed": false,
  "totalErrors": 0,
  "systemError": "tsc command not found. Ensure TypeScript is installed: cd react-app && npm install",
  "errorsBySkill": {},
  "buildPlan": "compiler/orchestrator/build-plan.json",
  "generatedAt": "<ISO 8601 timestamp>"
}
```

### Field descriptions

| Field | Description |
|---|---|
| `passed` | `true` only if tsc exited 0 with no errors |
| `totalErrors` | Sum of all error counts across all skills |
| `systemError` | Non-null only if tsc could not be run (system-level failure) |
| `errorsBySkill` | Map of skill name → error group |
| `errorsBySkill.{skill}.errorCount` | Number of errors attributed to this skill |
| `errorsBySkill.{skill}.affectedFiles` | Deduplicated list of files with errors for this skill |
| `errorsBySkill.{skill}.errors` | Full list of parsed error objects |
| `errorsBySkill.{skill}.errors[].file` | Normalized forward-slash path |
| `errorsBySkill.{skill}.errors[].line` | 1-based line number |
| `errorsBySkill.{skill}.errors[].col` | 1-based column number |
| `errorsBySkill.{skill}.errors[].code` | TypeScript error code (e.g., `"TS2345"`) |
| `errorsBySkill.{skill}.errors[].message` | Full error message, including continuation lines |
| `errorsBySkill.{skill}.errors[].elementId` | Source element ID from build plan, or `null` for Composer files |
| `errorsBySkill.{skill}.errors[].componentName` | PascalCase component name, or `null` |
| `errorsBySkill.{skill}.reRunInstruction` | Actionable re-run instruction for the Orchestrator |
| `buildPlan` | Path to the build plan used for this validation run |

---

## Error Handling

| Situation | Action |
|---|---|
| `composer.done` missing | `passed: false`, `error: "composer.done not found — Phase 4 incomplete"`, write report, stop. |
| `build-plan.json` missing | `passed: false`, `error: "build-plan.json not found"`, write report, stop. |
| `build-plan.json` has `halted: true` | `passed: false`, `error: "build-plan.json is halted"`, write report, stop. |
| `tsc` command not found | Set `systemError: "tsc command not found. Run: cd react-app && npm install"`. Set `passed: false`. Write report. |
| `react-app/tsconfig.json` not found | Set `systemError: "react-app/tsconfig.json missing"`. Set `passed: false`. Write report. |
| tsc output contains only warnings (no `error` keyword) | Treat as passing. `passed: true`. Log warnings in a top-level `warnings` array if desired. |
| Error file not in `outputFiles` and not in Composer outputs | Assign `skill: "unknown"`. Include in report. Do not halt. |
| Duplicate tsc error lines in output | Deduplicate by `(file, line, col, code)` before writing the report. |
| `validation-report.json` already exists | Overwrite it. |

---

## Completion Signal

No completion signal file is written. The Orchestrator reads `validation-report.json` directly to determine whether to re-invoke failed skills or declare the pipeline complete.

The pipeline is considered **complete and successful** when `validation-report.json` contains `"passed": true`.

The pipeline triggers **selective re-runs** when `passed: false` and `systemError: null` — the Orchestrator reads `errorsBySkill` and re-invokes each listed skill's converter agent with the `reRunInstruction` injected as additional context.
