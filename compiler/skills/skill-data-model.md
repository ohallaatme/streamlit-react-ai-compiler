---
name: skill-data-model
version: 1.0
model: opus-4-7
elements: []
fsd_layer: none
registry_slice: compiler/registry/by-skill/skill-data-model.json
phase: 0
---

## Purpose

`skill-data-model` is the Phase 0 pre-flight assessment. It runs **before** the Analyzer agent and decides whether the Streamlit app's data model is feasible for the target Vite + React + TanStack Query + DuckDB-WASM architecture. Its single output, `data-model-assessment.json`, can halt the entire pipeline.

This skill does not emit any React code. It produces a structured assessment that:
1. Derives the Lowest Common Aggregation Grain (LCAG) per page — the single query that every chart on that page will share.
2. Estimates row count, query time, and in-browser memory footprint for each LCAG.
3. Validates star-schema compliance of the underlying tables.
4. Scores feasibility `pass | warn | fail` per page and overall.
5. On any `fail`, sets `halted=true` so the orchestrator does not spawn the Analyzer.

Downstream skills — especially `skill-connections` — only generate hooks for LCAG queries that this skill approves.

---

## Input — Build Plan Section

Phase 0 has no `build-plan.json` yet. This skill consumes the raw Streamlit source plus live Snowflake MCP access:

- `streamlit/*.py` — all input Python files
- Snowflake MCP tools: `snowflake_describe_table`, `snowflake_execute_query`, `snowflake_table_metadata`
- Optional prior run: `compiler/orchestrator/data-model-assessment.json` (for incremental re-runs)

A lightweight pre-scan extracts every SQL string and Snowpark DataFrame chain in the source. Each is tagged with the Streamlit page file it belongs to.

---

## Conversion Patterns

This skill produces analysis, not code. The patterns below are algorithmic.

### LCAG Derivation Algorithm

```
For each page P in streamlit/*.py:
  1. Collect all SQL queries Q[1..n] and Snowpark chains executed on that page.
  2. Parse each Q[i]:
       - extract SELECT columns C[i]
       - extract FROM/JOIN tables T[i]
       - extract WHERE predicates W[i]
       - extract GROUP BY grain G[i]
  3. Let ALL_COLS = union(C[1..n])
     Let ALL_TABLES = union(T[1..n])
     Let COMMON_FILTERS = intersection(W[1..n])  // only filters present in EVERY query
  4. For each table in ALL_TABLES:
       - classify as FACT (has measures + foreign keys) or DIMENSION
       - via snowflake_describe_table + heuristics (column name patterns, cardinality)
  5. Determine finest grain G* = the cross-product of dimension columns referenced
     anywhere on the page, at the finest granularity used.
  6. Construct LCAG SQL:
       SELECT <G* columns>, <aggregated measure expressions>
       FROM <fact table>
       JOIN <dimension tables ON FK>
       WHERE <COMMON_FILTERS>
       GROUP BY <G* columns>
  7. Issue Snowflake MCP: SELECT COUNT(*) FROM (<LCAG>)  → rows
     Also: EXPLAIN / sample-time measurement → est_query_time_ms
     Also: sum of column byte sizes × rows → est_memory_mb
  8. For each dimension column in G*, query distinct cardinality.
  9. Score feasibility (see thresholds).
```

### Feasibility Thresholds

```
PASS  : rows < 500_000 AND query_time < 2_500ms AND memory < 100 MB AND max_dim_cardinality < 5_000
WARN  : rows in [500_000, 2_000_000) OR query_time in [2.5s, 5s) OR memory in [100, 300) MB OR cardinality in [5_000, 50_000)
FAIL  : rows >= 2_000_000 OR query_time >= 5s OR memory >= 300 MB OR cardinality >= 50_000
```

Page feasibility = worst of the four dimensions. Overall feasibility = worst across pages.

### Star Schema Compliance Check

For each table referenced:
- Has it got a clear primary key? (single column, unique, NOT NULL)
- Are the foreign keys to dimensions explicit (column name pattern `*_ID`, `*_KEY`, or declared FK)?
- Are measures (numeric columns intended for aggregation) isolated to fact tables?
- Are dimension tables small enough (<100k rows) and wide enough (>3 attribute columns)?

Compliance score:
- `pass`: every table cleanly classified, all FK relations resolvable.
- `warn`: minor issues — e.g. snowflaked dimensions (acceptable but suboptimal), missing FK declarations but inferable.
- `fail`: non-normalized blob, no clear fact/dim split, JSON-heavy schema, recursive self-joins.

### Output JSON Shape

```json
{
  "generatedAt": "2026-05-18T12:00:00Z",
  "overallFeasibility": "warn",
  "halted": false,
  "pages": [
    {
      "pageFile": "streamlit/sales.py",
      "factTable": "SALES_FACT",
      "dimensionTables": ["DIM_REGION", "DIM_PRODUCT", "DIM_DATE"],
      "lcagQuery": "SELECT d.date, r.region_name, p.product_name, SUM(f.amount) AS amount FROM SALES_FACT f JOIN DIM_DATE d ON f.date_id=d.id JOIN DIM_REGION r ON f.region_id=r.id JOIN DIM_PRODUCT p ON f.product_id=p.id GROUP BY 1,2,3",
      "estimatedRows": 412_000,
      "estimatedQueryTimeMs": 1_900,
      "estimatedMemoryMB": 78,
      "dimensionCardinality": { "date": 1_095, "region_name": 24, "product_name": 312 },
      "starSchemaCompliance": "pass",
      "feasibility": "pass",
      "issues": [],
      "recommendations": []
    },
    {
      "pageFile": "streamlit/transactions.py",
      "factTable": "TRANSACTIONS",
      "dimensionTables": [],
      "lcagQuery": "SELECT * FROM TRANSACTIONS",
      "estimatedRows": 4_800_000,
      "estimatedQueryTimeMs": 6_200,
      "estimatedMemoryMB": 410,
      "dimensionCardinality": { "transaction_id": 4_800_000 },
      "starSchemaCompliance": "fail",
      "feasibility": "fail",
      "issues": [
        "Transactions table queried at row grain; no aggregation possible from current SQL.",
        "No dimension tables detected — schema is flat/denormalized.",
        "Estimated micro-cube exceeds 300 MB browser memory budget."
      ],
      "recommendations": [
        "Introduce dimension tables (DIM_CUSTOMER, DIM_PRODUCT, DIM_DATE) and refactor source query to aggregate at customer/day grain.",
        "Alternatively, page should use server-side pagination with TanStack Table virtualization rather than the micro-cube pattern.",
        "Consider Snowflake materialized view: MV_TRANSACTIONS_DAILY."
      ]
    }
  ],
  "globalRecommendations": [
    "Pipeline halted: transactions page exceeds feasibility thresholds. Address recommendations and re-run."
  ]
}
```

### Halt Semantics

- `halted=true` ⇒ `compiler/orchestrator/trigger.js` must not invoke the Analyzer.
- The orchestrator surfaces `globalRecommendations` to the developer as the failure message.
- A subsequent run with corrected source automatically resumes from Phase 0.

### WARN Behavior

WARN does not halt. The assessment proceeds to Phase 1, and the recommendations are attached to `conversion-manifest.json` so later skills can surface them as comments in generated files. Typical WARN remediations:

- "Add `WHERE date >= DATEADD(month, -12, CURRENT_DATE)` partition prune to LCAG."
- "Coarsen grain from day → week to drop row count below 500k."
- "Create materialized view `MV_<table>_LCAG` to absorb the aggregation cost."

---

## Output — File Writing

Single output: `compiler/orchestrator/data-model-assessment.json` (shape above).

No files are written to `react-app/`. This skill never produces TypeScript or JSX.

If a previous assessment exists and the underlying SQL has not changed (hash match against `streamlit/*.py`), this skill short-circuits and reuses the prior assessment.

---

## Hook Signal

On completion, append to `compiler/orchestrator/skill-output-log.jsonl`:

```json
{
  "skill": "skill-data-model",
  "phase": 0,
  "status": "ok",
  "overallFeasibility": "warn",
  "halted": false,
  "pageCount": 4,
  "lcagsApproved": 3,
  "lcagsRejected": 1
}
```

When halted:

```json
{
  "skill": "skill-data-model",
  "phase": 0,
  "status": "halt",
  "halted": true,
  "failingPages": ["streamlit/transactions.py"]
}
```

The orchestrator inspects this line and decides whether to proceed.

---

## Gemini Review Trigger

Call `gemini_review` when:
1. `starSchemaCompliance === 'fail'` on any page (non-normalized schema detected).
2. LCAG derivation is ambiguous — two or more candidate grains have similar cardinality (within 10%) and the algorithm cannot deterministically choose.
3. Any referenced table has no clear fact-or-dimension designation after heuristic classification.
4. A page contains both Snowpark DataFrame chains and raw SQL with non-obvious semantic equivalence — Gemini cross-checks the merged LCAG.
5. Estimated query time falls in the WARN band but rows are PASS (suggests missing index / clustering — Gemini suggests Snowflake-side optimization).
6. Any page references a Snowflake VARIANT column at the row grain — Gemini reviews whether the JSON shape is stable enough to project into typed columns.
