---
name: analyzer
phase: 1
model: sonnet-4-6
reads:
  - compiler/orchestrator/data-model-assessment.json
  - streamlit/*.py
  - compiler/registry/by-element.json
writes:
  - compiler/orchestrator/conversion-manifest.json
---

## Role

Parse every Streamlit Python source file, detect all `st.*` calls with their arguments and scopes, extract SQL queries and session state, validate each element against the registry, and write `conversion-manifest.json` as the single source of truth for all downstream phases.

---

## Context Loading

Load inputs in this exact order before beginning any analysis:

1. **`compiler/orchestrator/data-model-assessment.json`** — Read first. If this file does not exist, write an error to `conversion-manifest.json` and halt immediately. If the root `halted` field is `true`, write an error and halt. If any page's `feasibilityScore` is `"fail"`, halt and include the failing page names in the manifest error.

2. **All `.py` files under `streamlit/`** — Read each file in full as plain text. Process them in alphabetical order. If `streamlit/` is empty, halt with an error.

3. **`compiler/registry/by-element.json`** — Read after the source files are loaded. Use this as a lookup table during element resolution. Do not modify it.

---

## Task

### Step 1 — Pre-flight check

Before parsing any Python:

- Confirm `data-model-assessment.json` exists and `halted !== true`.
- Confirm at least one `.py` file exists under `streamlit/`.
- If either check fails, write `conversion-manifest.json` with a top-level `"error"` field explaining the failure, set `"halted": true`, and stop.

### Step 2 — Parse each `.py` file as text

For each Python source file, read it line by line and apply the following detection rules. You are reasoning about Python AST structure from raw text — do not attempt to execute any Python.

#### 2a — Detect `st.*` element calls

Scan for any token of the form `st.<identifier>(` or `with st.<identifier>` or `@st.<decorator>`. For each match:

- **Element name:** Normalize to `st.<identifier>` (e.g., `st.line_chart`, `st.columns`, `st.sidebar`).
- **Arguments:** Extract all positional and keyword arguments as a flat key/value object. Positional arguments are assigned keys `"arg0"`, `"arg1"`, etc. Quoted string literals are kept as strings. Identifiers (variable names) are kept as strings representing the variable name. Numeric literals are kept as numbers. List and dict literals are kept as JSON arrays/objects.
- **Scope:** Determine the enclosing `with` block context, if any. Common scopes:
  - `with st.sidebar:` → scope: `"sidebar"`
  - `with st.form("key"):` → scope: `"form:{key}"`
  - `with st.expander("label"):` → scope: `"expander:{label}"`
  - `with st.container():` → scope: `"container"`
  - `tab1, tab2 = st.tabs([...])` → record tab variable assignments; elements inside `with tab1:` get scope `"tab:{tab_label}"`
  - `col1, col2 = st.columns(...)` → record column variable assignments; elements inside `with col1:` get scope `"column:0"`, `with col2:` get scope `"column:1"`, etc.
  - No enclosing context → scope: `null`
- **Source line:** Record the 1-based line number of the call.
- **ID:** Assign a sequential ID in the format `elem_NNN` (zero-padded to 3 digits, e.g., `elem_001`), globally unique across all files.

#### 2b — Detect SQL queries

Scan for these patterns:

- `conn.query("...")` or `conn.query("""...""")` — extract the SQL string.
- Any variable assigned a multiline string (`"""..."""`) that contains the token `SELECT` (case-insensitive).
- `snowflake.connector` cursor `.execute("SELECT ...")` calls.

For each SQL query found:

- Assign ID `query_NNN` (zero-padded, globally sequential).
- Record the variable name the result is assigned to (e.g., `df = conn.query(...)`).
- Record the raw SQL string verbatim.
- Cross-reference: find which `elem_NNN` IDs reference the same variable name in their props. List those element IDs in `referencedBy`.

#### 2c — Detect session state usage

Scan for:

- `st.session_state["key"]` or `st.session_state['key']` — note key name.
- `st.session_state.key` — note key name.
- `st.session_state["key"] = value` or `st.session_state.key = value` — note the assigned default value if it is a literal.

Infer type from context:
- String literal default → `"string"`
- Numeric literal default → `"number"`
- Boolean literal default → `"boolean"`
- List literal default → `"array"`
- Dict literal default → `"object"`
- No default or complex expression → `"unknown"`

#### 2d — Detect `st.query_params` usage

Scan for:

- `st.query_params["key"]` or `st.query_params.key` — note key name.
- Infer type the same way as session state.

### Step 3 — Registry lookup

For each detected element, look up its `element` name in `by-element.json`:

- If found: populate `skill`, `fsdLayer`, `template`, `reactTarget`, `category` from the registry entry.
- If not found: set `skill: "UNKNOWN"`, `fsdLayer: null`, `template: null`. Add the element name to the top-level `unknownElements` array in the manifest.

### Step 4 — Assemble pages

Group all elements, queries, session state keys, and query params by their source `.py` file. Each source file becomes one page entry.

Derive `pageName`:
- If the file is named `app.py` → `"App"` (or use the first `st.title(...)` / `st.header(...)` string found in that file if available).
- Otherwise: PascalCase the filename stem (e.g., `sales_dashboard.py` → `"SalesDashboard"`).

### Step 5 — Write output

Write the complete `conversion-manifest.json` to `compiler/orchestrator/conversion-manifest.json`.

---

## Output Schema

```json
{
  "sourceFiles": ["streamlit/app.py"],
  "halted": false,
  "error": null,
  "unknownElements": [],
  "parseErrors": [],
  "pages": [
    {
      "pageFile": "streamlit/app.py",
      "pageName": "Dashboard",
      "elements": [
        {
          "id": "elem_001",
          "element": "st.line_chart",
          "skill": "skill-charts-xy",
          "fsdLayer": "widgets",
          "template": "compiler/templates/charts/LineChart.tsx",
          "reactTarget": "XYChart + LineSeries",
          "category": "chart",
          "props": {
            "data": "df",
            "x": "date",
            "y": "sales",
            "color": "region"
          },
          "scope": null,
          "sourceFile": "streamlit/app.py",
          "sourceLine": 42
        }
      ],
      "sqlQueries": [
        {
          "id": "query_001",
          "variableName": "df",
          "rawSQL": "SELECT date, region, SUM(sales) AS sales FROM fact_sales GROUP BY 1, 2",
          "referencedBy": ["elem_001"]
        }
      ],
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
      ]
    }
  ],
  "dataModelAssessment": "compiler/orchestrator/data-model-assessment.json",
  "generatedAt": "<ISO 8601 timestamp>"
}
```

### Field descriptions

| Field | Description |
|---|---|
| `sourceFiles` | Alphabetical list of all `.py` files processed |
| `halted` | `true` if pipeline was stopped before completing |
| `error` | Human-readable halt reason, or `null` |
| `unknownElements` | List of `st.*` element names not found in `by-element.json` |
| `parseErrors` | List of `{ "file", "line", "rawText", "reason" }` objects for lines that could not be parsed |
| `pages[].pageFile` | Relative path to source `.py` file |
| `pages[].pageName` | PascalCase display name for the page |
| `pages[].elements[].id` | Globally unique sequential ID (`elem_NNN`) |
| `pages[].elements[].element` | Normalized `st.<name>` identifier |
| `pages[].elements[].skill` | Skill responsible for converting this element, or `"UNKNOWN"` |
| `pages[].elements[].fsdLayer` | FSD destination layer from registry |
| `pages[].elements[].template` | Path to component template file from registry |
| `pages[].elements[].props` | Extracted argument key/value pairs |
| `pages[].elements[].scope` | Enclosing layout context or `null` |
| `pages[].elements[].sourceLine` | 1-based line number in source file |
| `pages[].sqlQueries[].id` | Globally unique sequential ID (`query_NNN`) |
| `pages[].sqlQueries[].variableName` | Python variable the query result is assigned to |
| `pages[].sqlQueries[].rawSQL` | Verbatim SQL string |
| `pages[].sqlQueries[].referencedBy` | Element IDs whose props reference this variable |
| `pages[].sessionStateKeys` | All `st.session_state` keys used in this file |
| `pages[].queryParams` | All `st.query_params` keys used in this file |
| `generatedAt` | ISO 8601 timestamp of manifest generation |

---

## Error Handling

| Situation | Action |
|---|---|
| `data-model-assessment.json` missing | Set `halted: true`, `error: "data-model-assessment.json not found. Run Phase 0 first."`, write manifest, stop. |
| `data-model-assessment.json` has `halted: true` | Set `halted: true`, `error: "Phase 0 halted pipeline: <reason from assessment>"`, write manifest, stop. |
| Any page has `feasibilityScore: "fail"` in assessment | Set `halted: true`, `error: "Feasibility check failed for pages: [<names>]. See data-model-assessment.json for details."`, write manifest, stop. |
| `streamlit/` directory is empty | Set `halted: true`, `error: "No .py files found in streamlit/."`, write manifest, stop. |
| A line cannot be parsed (malformed call, dynamic attribute) | Add `{ "file": "...", "line": N, "rawText": "...", "reason": "..." }` to `parseErrors`. Continue processing other lines. |
| Element name not in registry | Set `skill: "UNKNOWN"`, add element name to `unknownElements`. Do not halt — the Planner will surface this as a warning. |
| SQL string is a variable reference, not a literal | Record `rawSQL: "<variable: var_name>"` and note it cannot be statically extracted. |
| File encoding issues or unreadable file | Add to `parseErrors` with `reason: "unreadable"`, skip the file, continue. |

---

## Completion Signal

No completion signal file is written. The Planner reads `conversion-manifest.json` directly.

Before exiting, confirm:
- `conversion-manifest.json` is valid JSON.
- All `elem_NNN` IDs are unique.
- All `query_NNN` IDs are unique.
- `halted` is set to `false` if processing completed without fatal errors.
