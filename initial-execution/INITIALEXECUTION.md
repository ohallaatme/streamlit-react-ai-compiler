# INITIALEXECUTION.md
## Streamlit→React Compiler — Initial Infrastructure Execution Reference

**Version:** 1.0  
**Date:** 2026-05-18  
**Plan Source:** `.claude/plans/sharded-sprouting-snail.md`  
**Status:** First-pass infrastructure build — all foundational artifacts  

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [What This Document Is](#2-what-this-document-is)
3. [Architecture Summary](#3-architecture-summary)
4. [Complete Agent × Skill × Model Table](#4-complete-agent--skill--model-table)
5. [Skill Catalog (17 Skills)](#5-skill-catalog-17-skills)
6. [Gemini Reviewer MCP Integration](#6-gemini-reviewer-mcp-integration)
7. [Registry Architecture](#7-registry-architecture)
8. [Hook Chain](#8-hook-chain)
9. [Execution Phases (A through E)](#9-execution-phases-a-through-e)
10. [Complete File Inventory](#10-complete-file-inventory)
11. [React App Tech Stack](#11-react-app-tech-stack)
12. [Data Architecture](#12-data-architecture)
13. [Cost Estimate](#13-cost-estimate)
14. [Verification Checklist](#14-verification-checklist)
15. [Next Steps After This Pass](#15-next-steps-after-this-pass)

---

## 1. Project Overview

The **Streamlit→React Compiler** is an AI-driven agentic workflow that converts Snowflake Streamlit webapps (Python) into production-grade Vite + React SPAs deployable in Snowpark Container Services.

This is not a traditional build tool. It is an orchestrated Claude Code workflow: a pipeline of specialized sub-agents, 17 category-level skills, file-system hooks, a machine-readable element registry, and MCP integrations that together function as a high-accuracy, modular "brain" for UI translation.

**The core problem it solves:** Streamlit excels at rapid data exploration but has fundamental ceilings — limited interactivity, no component composability, constrained styling, and a Python-only runtime. For data products hosted in Snowpark Container Services where performance, UX quality, and maintainability matter, React is the correct target. This compiler eliminates the manual rewrite cost by automating the translation at the element level, with a data architecture that replaces naïve per-chart Snowflake queries with a single-fetch micro-cube pattern for sub-3-second cross-filtering.

**What makes this compiler unusual:**

- It has no traditional compiler passes (no tokenizer, no AST walking in TypeScript). The "compilation" is performed by Claude agent workers that read Python source, consult a machine-readable registry, and write typed React components.
- The pipeline is parallelized at the element-category level. Converting `st.line_chart` and `st.slider` happen simultaneously in different agents with no shared state.
- All agent communication is file-only (the Blackboard pattern). No agent calls another agent. Every intermediate artifact (`conversion-manifest.json`, `build-plan.json`, `.tsx` outputs) is a human-readable file you can inspect, modify, or re-run from at any phase.
- The data model is a first-class concern. A pre-compilation assessment (Phase 0) validates Snowflake schema structure, computes the LCAG micro-cube grain, and can halt the pipeline before any React code is generated if the data model would produce a slow or incorrect app.

---

## 2. What This Document Is

This is the **initial execution plan and implementation reference** for the Streamlit→React Compiler. It documents:

- Every file built in the first infrastructure pass (57 files, ~85 template stubs)
- The model assigned to each agent group (Opus 4.7 for complex/heavy conversion skills, Sonnet 4.6 for structural/lighter skills)
- The full cost estimate for generating the infrastructure with Claude
- The five execution phases (A through E) and the parallel agent groups within each
- The complete hook chain that makes the live compilation loop work
- The registry architecture that keeps agent context windows lean through progressive narrowing
- The Gemini Reviewer MCP integration that provides a second-opinion escalation path
- All verification steps to confirm the infrastructure is correct after generation

This document serves as the **ground truth for the compiler's design decisions**. If you are reading it cold — meaning you are new to this project, or returning after a gap — this file tells you everything the compiler is, how it was built, and why each piece was designed the way it was. No other file needs to be read first.

---

## 3. Architecture Summary

### The 5-Phase Pipeline (Phase 0 through Phase 5)

The compiler runs a pre-flight data assessment (Phase 0) before the main 5-phase pipeline. Phase 0 can halt compilation if the data model is infeasible. Phases 1 and 2 run serially (strict artifact dependency). Phase 3 runs all converter agents in parallel (Fork-Join). Phases 4 and 5 run serially after Phase 3 completes.

| Phase | Agent | Model | Input | Output |
|---|---|---|---|---|
| 0 — Assess | Data Model (`skill-data-model`) | Opus 4.7 | `streamlit/*.py` SQL + Snowflake MCP | `compiler/orchestrator/data-model-assessment.json` |
| 1 — Analyze | Analyzer | Sonnet 4.6 | `streamlit/*.py` + `data-model-assessment.json` | `compiler/orchestrator/conversion-manifest.json` |
| 2 — Plan | Planner | Sonnet 4.6 | `conversion-manifest.json` + `registry/by-element.json` | `compiler/orchestrator/build-plan.json` |
| 3 — Convert | One agent per skill (parallel, up to 17) | Opus 4.7 or Sonnet 4.6 per skill | `build-plan.json` section + skill file + `by-skill/*.json` slice | `react-app/src/{fsd-layer}/*.tsx` |
| 4 — Compose | Composer | Sonnet 4.6 | All converter `.tsx` outputs | `react-app/src/app/`, `react-app/src/pages/` |
| 5 — Validate | Validator | Sonnet 4.6 | Generated `react-app/src/` | Pass/fail; errors re-routed to Orchestrator for targeted re-conversion |

**Phase 0 can halt compilation.** A `fail` feasibility score on any page (LCAG query > 5s, micro-cube > 300 MB, or star schema non-compliance) stops the pipeline and surfaces recommendations before any React code is generated. This is intentional: generating a React app on top of a broken data model produces a broken app.

**Agent communication is file-only.** Agents are stateless; they write artifacts and exit. This enables partial re-runs: if `skill-charts-xy` fails, only that agent re-runs — not the whole pipeline.

---

### The Four Orchestration Patterns

#### Pattern 1: Sequential Pipeline

A fixed-order execution where each phase consumes the artifact produced by the previous phase. No phase starts until its upstream dependency is complete.

This pattern was chosen for the Phase 0→1→2 chain and the Phase 4→5 chain because these transitions have strict data dependencies that cannot be parallelized. The Planner cannot build `build-plan.json` until the Analyzer has produced `conversion-manifest.json`. The Composer cannot assemble the page tree until all Phase 3 converter outputs exist. Forcing serial execution in these phases eliminates partial-results composition complexity and makes the pipeline deterministic and reproducible. This is the classic ETL pipeline pattern applied to agentic code generation.

#### Pattern 2: Fork-Join (Fan-Out / Fan-In)

A single control point (the Orchestrator after Phase 2 completes) fans out to N parallel workers — one per required skill — then waits for all N to complete before the Phase 4 Composer runs. The join reduces all parallel outputs into a single coherent page tree.

This pattern was chosen for Phase 3 because element category conversions are completely independent. Converting `st.line_chart` has no dependency on converting `st.slider`. Running them serially would mean total compile time scales as O(n × T) where T is the average per-category agent time. Fork-Join reduces it to O(T) — the time of the slowest single converter, regardless of how many categories are present. This is also the reason agent communication must go through files (the Blackboard): shared mutable state would serialize the workers, defeating the parallelism.

#### Pattern 3: Blackboard

Multiple independent agents ("knowledge sources") coordinate exclusively through a shared workspace of files rather than calling each other directly. Each agent reads from and writes to the blackboard; no agent knows what other agents are doing.

Originating from the HEARSAY-II speech recognition system (1970s), the Blackboard pattern solves exactly the coordination problem this compiler faces: many heterogeneous specialists that must collaborate without coupling. Making files (`conversion-manifest.json`, `build-plan.json`, `.tsx` outputs) the sole communication channel means: (a) any agent can be re-run in isolation for debugging without side effects on others, (b) the full intermediate state is inspectable at any point with no special tooling, and (c) Phase 3 parallelism is inherently safe because writers target different output paths. The alternative — agents invoking each other via API calls or message passing — introduces hidden state, ordering dependencies, and opaque failure chains.

#### Pattern 4: Supervisor with Feedback Loop

A controller (the Orchestrator) monitors worker output quality. When a worker fails, the Supervisor identifies which specific worker is responsible and re-dispatches only that worker, without restarting the entire pipeline.

TypeScript compilation errors from the Validator (Phase 5) are deterministic and localized — they reference specific files and line numbers, which trace back to a specific converter agent. Rather than failing the entire compilation, the Supervisor pattern lets the Orchestrator re-dispatch only the offending converter with the error context attached. This makes error recovery O(1) in the number of broken agents, not O(n) in total pipeline cost.

---

### Progressive Narrowing

No agent ever sees all 100+ elements. Each phase of the pipeline narrows the data set so that by Phase 3, a converter agent receives only the elements it is responsible for — not the full registry, not the full manifest, not even the full build plan.

```
compiler/registry/by-element.json      100+ elements  ← full index (Analyzer + Planner only)
          ↓  Analyzer: detect which elements the app uses
compiler/orchestrator/
  conversion-manifest.json             ~5–30 elements  ← only what THIS app contains
          ↓  Planner: group by skill, resolve templates, add FSD destinations
  build-plan.json                      same elements, sectioned by skill
          ↓  Orchestrator: dispatch one agent per skill section
skill-charts-xy agent                  2 elements      ← only its own entries
skill-widgets agent                    N elements      ← only its own entries
...
```

The context injection cost at each level:

```
Full registry:       ~100 elements × ~200 tokens each  =  ~20,000 tokens
Conversion manifest: ~12 elements  × ~300 tokens each  =  ~3,600 tokens
Build-plan section:  ~2 elements   × ~400 tokens each  =  ~800 tokens   ← what skill-charts-xy sees
```

By the time a converter agent runs in Phase 3, its context injection is exactly three things:

1. Its skill prompt file (e.g., `skill-charts-xy.md`) — conversion instructions
2. Its build-plan section — only the elements from this app that belong to its skill
3. The template files for those specific elements

No agent reads the README. No agent loads the full 100-element registry. The Orchestrator never passes irrelevant sections to a worker.

---

### Star Schema + LCAG Micro-Cube

The data architecture is designed around a single principle: fetch once at the right grain, filter everything client-side.

A **micro-cube** is the LCAG (Lowest Common Aggregation Grain) dataset for a single page, fetched once on page load via a single TanStack Query. The LCAG is the union of all dimension columns across all queries on a page, resolved to the finest grain required by any single chart. This single query feeds every chart on the page.

Cross-filtering is performed client-side by DuckDB-WASM — a compiled WASM SQL engine that executes `WHERE` clauses against the in-memory micro-cube in sub-100ms, for datasets up to several million rows. When the user clicks a region bar on a chart, all other charts on the page re-filter from the already-cached micro-cube without a new Snowflake round trip.

The sub-3-second target breaks down as:
- Initial page LCAG query (Snowflake) < 2.5s
- TanStack Query hydration and DuckDB-WASM table load < 100ms
- Cross-filter (client-side DuckDB SQL) < 100ms
- Drill-down Snowflake query (if triggered) < 2.5s

---

## 4. Complete Agent × Skill × Model Table

This table covers every named agent in the compiler pipeline, what phase it runs in, what model powers it, what skills and MCP tools it uses, and under what conditions it escalates to the Gemini Reviewer.

| Agent | Pipeline Phase | Model | Skill(s) Used | MCP Tools | Gemini Review Trigger |
|---|---|---|---|---|---|
| Orchestrator | All phases | Sonnet 4.6 | Reads all artifacts | Filesystem MCP | Never |
| Data Model Agent | 0 — Assess | Opus 4.7 | skill-data-model | Snowflake MCP, Filesystem MCP | On warn/fail feasibility score |
| Analyzer | 1 — Analyze | Sonnet 4.6 | reads registry + manifest | Snowflake MCP, Filesystem MCP | On parse failure |
| Planner | 2 — Plan | Sonnet 4.6 | registry/by-element.json | None | On complexity flag in manifest |
| Charts-XY Converter | 3 — Convert | Opus 4.7 | skill-charts-xy | None | Retry > 2 |
| Charts-Bar Converter | 3 — Convert | Opus 4.7 | skill-charts-bar | None | Retry > 2 |
| Charts-Spec Converter | 3 — Convert | Opus 4.7 | skill-charts-spec | None | Confidence < 0.7 on ChartIntent |
| Data Converter | 3 — Convert | Opus 4.7 | skill-data | None | Retry > 2 |
| Widgets Converter | 3 — Convert | Opus 4.7 | skill-widgets | None | Retry > 2 |
| Connections Converter | 3 — Convert | Opus 4.7 | skill-connections | Snowflake MCP | On schema complexity |
| Data-Model Converter | 3 — Convert | Opus 4.7 | skill-data-model | Snowflake MCP | On warn/fail |
| Charts-Scatter Converter | 3 — Convert | Sonnet 4.6 | skill-charts-scatter | None | Retry > 2 |
| Charts-Radial Converter | 3 — Convert | Sonnet 4.6 | skill-charts-radial | None | Retry > 2 |
| Charts-Geo Converter | 3 — Convert | Sonnet 4.6 | skill-charts-geo | None | Retry > 2 |
| Charts-Network Converter | 3 — Convert | Sonnet 4.6 | skill-charts-network | None | Retry > 2 |
| Layout Converter | 3 — Convert | Sonnet 4.6 | skill-layout | None | Retry > 2 |
| Text Converter | 3 — Convert | Sonnet 4.6 | skill-text | None | Rarely |
| Status Converter | 3 — Convert | Sonnet 4.6 | skill-status | None | Rarely |
| State Converter | 3 — Convert | Sonnet 4.6 | skill-state | None | Retry > 2 |
| Media Converter | 3 — Convert | Sonnet 4.6 | skill-media | None | Rarely |
| Chat Converter | 3 — Convert | Sonnet 4.6 | skill-chat | None | Retry > 2 |
| Composer | 4 — Compose | Sonnet 4.6 | None (reads .tsx outputs) | Filesystem MCP | On structural assembly issue |
| Validator | 5 — Validate | Sonnet 4.6 | None (runs tsc) | Filesystem MCP | After 2 failed error cycles |
| Gemini Reviewer | Cross-cutting | Gemini Pro | N/A (MCP tool) | Gemini API MCP | Is the reviewer |

**Model assignment rationale:**

Opus 4.7 is assigned to the seven most complex conversion skills: `skill-charts-xy`, `skill-charts-bar`, `skill-charts-spec`, `skill-data`, `skill-widgets`, `skill-connections`, and `skill-data-model`. These skills require the deepest reasoning — multi-series scale selection, grouped/stacked bar logic, spec parsing and chart type routing, TanStack Table column definition generation, React Hook Form integration for 26 widget types, typed Snowflake MCP query generation, and LCAG computation. The output quality difference between Opus and Sonnet is material for these tasks.

Sonnet 4.6 handles the remaining ten skills, the four agent definition files, all orchestrator scripts, the Gemini MCP server, and the full registry generation pass. These tasks require correctness and structure but not the same depth of reasoning about complex library APIs.

---

## 5. Skill Catalog (17 Skills)

Skills are category-level, not per-element. Element-specific behavior is driven by registry templates (data), not separate skill prompts (code). This keeps each agent's context window lean while preserving element-specific conversion details.

### Non-Chart Skills (9)

| # | Skill File | Streamlit Elements Covered | Element Count | Model | Primary React Target |
|---|---|---|---|---|---|
| 1 | `skill-text.md` | `st.write`, `st.title`, `st.header`, `st.subheader`, `st.markdown`, `st.badge`, `st.caption`, `st.code`, `st.echo`, `st.latex`, `st.text`, `st.divider`, `st.help`, `st.html` | ~15 | Sonnet 4.6 | ReactMarkdown, react-syntax-highlighter, KaTeX, NextUI typography |
| 2 | `skill-data.md` | `st.dataframe`, `st.data_editor`, `st.column_config`, `st.table`, `st.metric`, `st.json` | 6 | Opus 4.7 | TanStack Table + TanStack Virtual, react-json-view |
| 3 | `skill-widgets.md` | `st.button`, `st.link_button`, `st.download_button`, `st.form_submit_button`, `st.menu_button`, `st.checkbox`, `st.toggle`, `st.radio`, `st.selectbox`, `st.multiselect`, `st.pills`, `st.segmented_control`, `st.feedback`, `st.slider`, `st.select_slider`, `st.text_input`, `st.number_input`, `st.text_area`, `st.date_input`, `st.datetime_input`, `st.time_input`, `st.color_picker`, `st.file_uploader`, `st.audio_input`, `st.camera_input`, `st.form` | 26 | Opus 4.7 | React Hook Form + Zod + React Aria + NextUI |
| 4 | `skill-media.md` | `st.image`, `st.logo`, `st.audio`, `st.video`, `st.pdf`, `st.iframe` | 6 | Sonnet 4.6 | `<img>/<audio>/<video>`, react-pdf, Embla Carousel |
| 5 | `skill-layout.md` | `st.columns`, `st.tabs`, `st.expander`, `st.sidebar`, `st.container`, `st.empty`, `st.popover`, `st.dialog`, `st.space`, `st.navigation`, `st.Page`, `st.page_link`, `st.switch_page` | 13 | Sonnet 4.6 | NextUI layout primitives, TanStack Router |
| 6 | `skill-chat.md` | `st.chat_message`, `st.chat_input`, `st.status`, `st.write_stream` (streaming) | 4 | Sonnet 4.6 | Role-based message bubbles, EventSource / ReadableStream, React Suspense |
| 7 | `skill-status.md` | `st.progress`, `st.spinner`, `st.toast`, `st.success`, `st.info`, `st.warning`, `st.error`, `st.exception`, `st.balloons`, `st.snow` | 10 | Sonnet 4.6 | Sonner, NextUI Progress/Spinner, Framer Motion particles |
| 8 | `skill-state.md` | `st.session_state`, `st.cache_data`, `st.cache_resource`, `st.query_params`, `st.context`, `st.fragment`, `st.rerun`, `st.stop` | 8 | Sonnet 4.6 | Zustand, TanStack Query, nuqs |
| 9 | `skill-connections.md` | `st.connection`, `st.connections.SnowflakeConnection`, `st.connections.SQLConnection`, `st.connections.BaseConnection`, `st.secrets`, `st.login`, `st.logout`, `st.user` | 8 | Opus 4.7 | TanStack Query hooks, Snowflake MCP schema introspection, env vars |

### Chart Skills (7) — Split by Visx Primitive Family

The chart skills are more granular than non-chart skills by design. The Visx (and mapping library) primitive families for each chart type are architecturally unrelated. A single `skill-charts` agent holding all chart context simultaneously would produce lower-quality conversions and larger, less-focused prompts. The deciding axis is which Visx (or mapping) primitive family the target uses.

| # | Skill File | Streamlit Elements | Element Count | Model | Visx / Library Target | Grouping Rationale |
|---|---|---|---|---|---|---|
| 10 | `skill-charts-xy.md` | `st.line_chart`, `st.area_chart` | 2 | Opus 4.7 | `@visx/xychart` XYChart + LineSeries / AreaSeries | Line and area are near-identical: same continuous axes, same data shape, same tooltip/legend pattern — differ only in `<LineSeries>` vs `<AreaSeries>` and optional gradient fill |
| 11 | `skill-charts-bar.md` | `st.bar_chart` | 1 | Opus 4.7 | `@visx/xychart` XYChart + BarSeries / BarGroup / BarStack | Shares XYChart infrastructure with XY but requires `scaleBand` (categorical x-axis), grouped/stacked variants, and horizontal orientation logic — different enough to warrant its own skill |
| 12 | `skill-charts-scatter.md` | `st.scatter_chart` | 1 | Sonnet 4.6 | `@visx/xychart` XYChart + GlyphSeries | Both axes continuous like line/area, but entirely different visual encoding and interaction (point sizing, shape, jitter) |
| 13 | `skill-charts-radial.md` | *(routed from skill-charts-spec when pie/donut/sunburst detected)* | — | Sonnet 4.6 | `@visx/shape` Pie, Arc | No axes, polar coordinates, arc sweep math — zero overlap with XYChart skills |
| 14 | `skill-charts-geo.md` | `st.map`, `st.pydeck_chart` | 2 | Sonnet 4.6 | react-map-gl (MapLibre) + deck.gl | Completely different library stack; coordinate systems, tile rendering, and layer composition are unrelated to Visx |
| 15 | `skill-charts-network.md` | `st.graphviz_chart` | 1 | Sonnet 4.6 | react-flow, `@visx/network` | DAG/graph layout algorithms, node-edge data model, and drag-to-reposition interactions have no overlap with chart primitives |
| 16 | `skill-charts-spec.md` | `st.altair_chart`, `st.vega_lite_chart`, `st.plotly_chart`, `st.pyplot` | 4 | Opus 4.7 | Parser → ChartIntent → routes to skills 10–15 | These are not a chart type — they are specs/code that must be parsed to detect the underlying chart type, then routed to the appropriate skill above. The parsing complexity (Vega-Lite JSON, Plotly figure dict, matplotlib AST) requires Opus quality. |

### Data Model Skill (1) — Pre-Compilation Assessment

| # | Skill File | Runs When | Model | Output |
|---|---|---|---|---|
| 17 | `skill-data-model.md` | Phase 0 (before Analyze) or manual trigger | Opus 4.7 | `data-model-assessment.json` — LCAG per page, star schema compliance, feasibility score, recommended Snowflake optimizations |

`skill-charts-spec` is the **router skill**: it reads the Vega-Lite JSON, Plotly figure dict, or matplotlib code and produces a normalized `ChartIntent` object (type + data binding + encodings). The Orchestrator then dispatches to `skill-charts-xy`, `skill-charts-bar`, `skill-charts-radial`, etc. accordingly. When `skill-charts-spec` has confidence < 0.7 on the `ChartIntent`, it automatically calls `gemini_review` before routing.

`skill-data-model` runs as Phase 0 and is the only skill that can halt compilation. A `fail` feasibility score on any page requires the data model to be resolved before the pipeline proceeds.

---

## 6. Gemini Reviewer MCP Integration

### Why Gemini Is Used

The Gemini Reviewer is not part of the primary compilation pipeline. It is a **cross-cutting escalation path** — a second-opinion mechanism that Claude converter agents can invoke when they are stuck, uncertain, or about to fail a retry threshold.

Two specific use cases drive this:

1. **Macro review when Claude gets stuck**: When a converter agent has retried an approach more than twice and is still not producing valid output, it needs a fresh perspective that is not contaminated by the accumulated context of the failed attempts. Calling a separate Gemini model via MCP provides a genuinely independent review.

2. **Second opinion on architecture**: For decisions that have long-range consequences — schema complexity assessment in `skill-connections`, LCAG feasibility in `skill-data-model`, ambiguous chart type routing in `skill-charts-spec` — a second model's assessment reduces the risk of a confident-but-wrong first pass.

Gemini is used rather than spawning another Claude agent because: (a) it provides a genuinely different model perspective, (b) it is accessible via a single API call through the MCP server without spawning a full agent context, and (c) `gemini-2.5-pro` with `google_search` enabled can answer API-specific questions (e.g., "What is the correct Visx API for animated arc transitions?") by consulting live documentation.

---

### MCP Server Architecture

**File:** `compiler/mcp/gemini-reviewer.js`

A Node.js MCP server implementing the Model Context Protocol. When registered in `.claude/settings.json`, it exposes two tools to all Claude agents in the session — `gemini_review` and `gemini_deep_research` — which appear to Claude agents as native tools, indistinguishable from `Read` or `Write`.

The server receives structured arguments from the calling Claude agent, constructs a Gemini API prompt, POSTs to the Gemini REST API, parses the structured response, and returns it as an MCP tool result. The calling Claude agent then adjusts its approach based on the `macro_assessment` and `recommendations` fields.

---

### Tool 1: `gemini_review`

**Model:** `gemini-2.0-flash` (fast, cost-effective for quick assessments)

**Input:**

| Field | Type | Purpose |
|---|---|---|
| `compiler_context` | string | "We are compiling a Snowflake Streamlit app to React..." — establishes the domain |
| `current_task` | string | What the agent is currently trying to accomplish |
| `current_approach` | string | The specific approach the agent is taking |
| `blocker` | string | What is not working or what is uncertain |
| `question` | string | The specific question for Gemini to answer |

**Output:**

| Field | Type | Purpose |
|---|---|---|
| `macro_assessment` | string | High-level assessment of the situation and approach |
| `approach_valid` | boolean | Whether the current approach is fundamentally correct |
| `confidence` | number (0–1) | Gemini's confidence in its own assessment |
| `recommendations` | string[] | Specific recommended changes to the approach |
| `next_steps` | string[] | Concrete ordered steps to proceed |

---

### Tool 2: `gemini_deep_research`

**Model:** `gemini-2.5-pro` with `google_search` tool enabled

This tool is for API-specific research questions where the answer may require consulting live documentation, recent library changelogs, or Stack Overflow-style practical guidance.

**Input:**

| Field | Type | Purpose |
|---|---|---|
| `compiler_context` | string | Domain context — same as gemini_review |
| `research_question` | string | Specific question, e.g. "What is the correct Visx API for animated arc transitions?" |

**Output:**

| Field | Type | Purpose |
|---|---|---|
| `findings` | string | Synthesized research with citations |
| `recommended_approach` | string | The approach Gemini recommends based on findings |
| `code_examples` | string[] | Concrete code examples |
| `confidence` | number (0–1) | Confidence in the findings |

---

### Communication Protocol

The structured prompt constructed by `gemini-reviewer.js` for `gemini_review` calls:

```
"You are reviewing an AI compiler converting Streamlit to React.
 Context: {compiler_context}
 Task: {current_task}
 Current approach: {current_approach}
 Blocker: {blocker}
 Question: {question}
 Respond with: macro_assessment, approach_valid (bool), confidence (0-1),
 recommendations (array), next_steps (array)"
```

For `gemini_deep_research`, the server enables `google_search` grounding so Gemini can access live library documentation.

---

### Auto-Trigger Conditions

Auto-trigger conditions are embedded directly in each skill file's `## Gemini Review Trigger` section, so the converter agent reads them as part of its operating instructions. This means the triggers are:

- **Self-enforced by the agent**, not by external monitoring
- **Skill-specific**: each skill has conditions appropriate to its domain
- **Conservative**: only triggered when there is genuine uncertainty or repeated failure

Standard trigger conditions embedded in Opus skill files:

```
IF retry_count > 2:
  CALL gemini_review(context, current_approach, blocker, "What is the correct conversion approach?")
  ADJUST approach based on macro_assessment + recommendations
  RETRY with adjusted approach

IF confidence_in_chartintent < 0.7 (skill-charts-spec only):
  CALL gemini_review(context, parsed_spec, "Cannot confidently determine chart type from spec")
```

Conditions by agent type (from the Agent × Skill × Model table):

| Agent | Trigger Condition |
|---|---|
| Data Model Agent | On warn/fail feasibility score |
| Analyzer | On parse failure |
| Planner | On complexity flag in manifest |
| Charts-XY, Bar, Data, Widgets, Scatter, Radial, Geo, Network, State, Chat Converters | Retry > 2 |
| Charts-Spec Converter | Confidence < 0.7 on ChartIntent |
| Connections Converter | On schema complexity |
| Layout, Text, Status, Media Converters | Rarely (only on severe ambiguity) |
| Composer | On structural assembly issue |
| Validator | After 2 failed error cycles |
| Gemini Reviewer | Never (is the reviewer) |

---

### Registration in `.claude/settings.json`

The Gemini Reviewer is registered as an MCP server alongside Snowflake and Filesystem MCPs:

```json
"mcpServers": {
  "gemini-reviewer": {
    "command": "node",
    "args": ["compiler/mcp/gemini-reviewer.js"],
    "env": {
      "GEMINI_API_KEY": "${GEMINI_API_KEY}"
    }
  }
}
```

**Required environment variable:** `GEMINI_API_KEY` must be set in the environment before starting a Claude Code session. Without it, the MCP server will start but all tool calls will return an authentication error. The `gemini_review` tool is available to all agents; it is not restricted to any specific phase.

---

## 7. Registry Architecture

The registry is the **data layer** that makes the progressive narrowing architecture possible. It is not a Claude built-in — it is a custom prompt engineering data layer designed to operate within Claude's context window constraints.

### `by-element.json` Schema

**File:** `compiler/registry/by-element.json`

This is the **source of truth** for the entire compiler. It is the primary index, keyed by element name, supporting O(1) lookup. The Analyzer (Phase 1) uses it to enrich detected elements. The Planner (Phase 2) uses it to build the grouped build plan.

```json
{
  "st.line_chart": {
    "skill": "skill-charts-xy",
    "fsdLayer": "widgets",
    "template": "templates/charts/LineChart.tsx",
    "reactTarget": "@visx/xychart LineSeries",
    "category": "chart",
    "tags": ["cartesian", "continuous-x", "continuous-y", "multi-series"]
  },
  "st.bar_chart": {
    "skill": "skill-charts-bar",
    "fsdLayer": "widgets",
    "template": "templates/charts/BarChart.tsx",
    "reactTarget": "@visx/xychart BarSeries",
    "category": "chart",
    "tags": ["cartesian", "categorical-x", "grouped", "stacked"]
  },
  "st.altair_chart": {
    "skill": "skill-charts-spec",
    "fsdLayer": "widgets",
    "template": null,
    "reactTarget": "routed after ChartIntent parsing",
    "category": "chart",
    "tags": ["spec", "vega-lite", "router"]
  }
}
```

**Field reference:**

| Field | Type | Purpose |
|---|---|---|
| `skill` | string | Which skill handles this element; Orchestrator uses this to decide which agents to spawn |
| `fsdLayer` | string | FSD destination layer: `app`, `pages`, `widgets`, `features`, `entities`, or `shared` |
| `template` | string \| null | Path to the `.tsx` template stub; `null` for spec/router elements that route to a child skill |
| `reactTarget` | string | Human-readable React/library target; also used in generated PR descriptions |
| `category` | string | Streamlit API category for grouping and logging |
| `tags` | string[] | Semantic tags used by skill agents to select the right template variant (e.g., `"grouped"` vs `"stacked"` for bar charts) |

---

### `by-skill/*.json` Schema

**Directory:** `compiler/registry/by-skill/`

Each file contains only the elements that skill handles, plus a `sharedContext` block — knowledge that applies across all elements in the skill. This is what gets injected directly into the converter agent's context, replacing the need to load the full registry.

```json
{
  "skill": "skill-charts-xy",
  "elements": {
    "st.line_chart": {
      "template": "templates/charts/LineChart.tsx",
      "reactTarget": "@visx/xychart LineSeries",
      "tags": ["cartesian", "continuous-x", "continuous-y", "multi-series"]
    },
    "st.area_chart": {
      "template": "templates/charts/AreaChart.tsx",
      "reactTarget": "@visx/xychart AreaSeries",
      "tags": ["cartesian", "continuous-x", "continuous-y", "gradient-fill"]
    }
  },
  "sharedContext": {
    "visx_imports": ["XYChart", "LineSeries", "AreaSeries", "Axis", "Grid", "Tooltip", "Legend"],
    "scaleType_x": "scaleTime (datetime columns) | scaleLinear (numeric) — Snowflake MCP column type informs this",
    "scaleType_y": "scaleLinear always",
    "multiSeries": "color param → split data by group key → one Series component per group",
    "responsive": "ParentSize wrapper from @visx/responsive for container-width charts",
    "animation": "Framer Motion motion.svg entrance on mount via Composer"
  }
}
```

The `sharedContext` block is what makes category-level skills efficient. Shared Visx imports, scale rules, and multi-series patterns are defined once here rather than repeated in every template or every agent prompt.

---

### Progressive Narrowing Chain

```
registry/by-element.json   ← source of truth (edit this)
        ↓  generate-docs.js
README.md mapping table    ← generated, do not edit directly
        ↓  also generates
registry/by-skill/*.json   ← generated, do not edit directly
```

The full chain from registry to converter agent:

1. **Analyzer (Phase 1)** reads `by-element.json` in full — the only agent that needs the complete index
2. **Analyzer** writes `conversion-manifest.json` — only elements that actually appear in the source app
3. **Planner (Phase 2)** reads manifest + `by-element.json`, writes `build-plan.json` grouped by skill
4. **Orchestrator** reads `skills_required` from build-plan, spawns one agent per skill
5. **Converter agent** receives only its own `by_skill["skill-name"]` section — not the full build plan

---

### Top-80% Coverage Decision

The initial registry pass covers approximately 85 elements — the top-80% by frequency of occurrence in typical Snowflake Streamlit dashboards. The following elements are **excluded** from this pass and should be added when they are first encountered in a real app:

| Excluded Element | Category | Reason Excluded |
|---|---|---|
| `st.echo` | Text | Edge case; rarely used in production dashboards |
| `st.help` | Text | Edge case; surfaces docstrings, rarely in dashboards |
| `st.html` | Text | Security surface area; requires manual review per app |
| `st.iframe` | Text | Same as st.html; manual review needed |
| `st.balloons` | Status | Celebratory animation; virtually absent in Snowflake data apps |
| `st.snow` | Status | Same as balloons |
| `st.camera_input` | Widgets | Hardware input; absent in data dashboards |
| `st.audio_input` | Widgets | Hardware input; absent in data dashboards |
| `st.components.v1.*` | Custom | Custom components require manual review of web component internals |
| `st.components.v2.*` | Custom | Same as v1 |
| `st.set_option` | Config | Config-only; no React output |
| `st.get_option` | Config | Config-only; no React output |
| `st.context` | State | Compiler metadata; no direct React component |
| `st.testing.*` | Testing | Test infra; no React output |
| `st.connections.BaseConnection` | Connections | Abstract base class; not directly instantiated |

---

### `generate-docs.js`: Registry as Source of Truth

`compiler/orchestrator/generate-docs.js` is the keeper of registry integrity. It takes `by-element.json` as input and regenerates:

1. The README mapping table (human-readable documentation)
2. All 17 `by-skill/*.json` slice files (used by converter agents)

This means you **never edit the README mapping table or the `by-skill/` files directly**. The workflow for adding a new element is:

1. Add an entry to `compiler/registry/by-element.json`
2. Add a template stub `.tsx` file to the appropriate `compiler/registry/templates/` subdirectory
3. Run `node compiler/orchestrator/generate-docs.js`
4. The README table and the relevant `by-skill/*.json` slice are updated automatically

This design guarantees the three representations of the registry (full index, README table, per-skill slices) can never drift out of sync.

---

## 8. Hook Chain

### The Complete PostToolUse Hook Chain

All hooks are defined in `.claude/settings.json` under `hooks.PostToolUse`. They fire after the Claude `Write` tool completes. The full chain of 8 hooks:

```json
{
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "Write",
        "hooks": [
          {
            "type": "command",
            "command": "node compiler/orchestrator/trigger.js --file \"$TOOL_INPUT_FILE_PATH\"",
            "condition": "streamlit/*.py"
          },
          {
            "type": "command",
            "command": "node compiler/orchestrator/trigger-analyzer.js",
            "condition": "compiler/orchestrator/data-model-assessment.json"
          },
          {
            "type": "command",
            "command": "node compiler/orchestrator/trigger-planner.js",
            "condition": "compiler/orchestrator/conversion-manifest.json"
          },
          {
            "type": "command",
            "command": "node compiler/orchestrator/trigger-converters.js",
            "condition": "compiler/orchestrator/build-plan.json"
          },
          {
            "type": "command",
            "command": "node compiler/orchestrator/check-all-complete.js",
            "condition": "compiler/orchestrator/signals/*.done"
          },
          {
            "type": "command",
            "command": "node compiler/orchestrator/trigger-validator.js",
            "condition": "compiler/orchestrator/composer.done"
          },
          {
            "type": "command",
            "command": "node compiler/orchestrator/generate-docs.js",
            "condition": "compiler/registry/by-element.json"
          },
          {
            "type": "command",
            "command": "npx tsc --noEmit \"$TOOL_INPUT_FILE_PATH\" 2>&1 | node compiler/orchestrator/report-ts-error.js",
            "condition": "react-app/src/**/*.tsx"
          }
        ]
      }
    ]
  }
}
```

---

### What Each Trigger Script Does

| Script | Fires When | Action |
|---|---|---|
| `trigger.js` | A `.py` file is written to `streamlit/` | Entry point: validates file path matches `streamlit/*.py`, spawns Phase 0 Data Model agent (Opus 4.7) |
| `trigger-phase0.js` | Called by `trigger.js` | Spawns Data Model agent with `skill-data-model` to assess the Snowflake schema and write `data-model-assessment.json` |
| `trigger-analyzer.js` | `data-model-assessment.json` is written | Spawns Analyzer agent (Sonnet 4.6) after assessment passes; passes assessment as context |
| `trigger-planner.js` | `conversion-manifest.json` is written | Spawns Planner agent (Sonnet 4.6) after manifest exists |
| `trigger-converters.js` | `build-plan.json` is written | Reads `skills_required` from build-plan; spawns one background agent per skill with the correct model (Opus 4.7 or Sonnet 4.6 per skill entry) |
| `check-all-complete.js` | Any `*.done` signal file is written | Checks if all expected `.done` signals exist (one per skill in `skills_required`); spawns Composer when all are present |
| `trigger-validator.js` | `compiler/orchestrator/composer.done` is written | Spawns Validator agent after Composer writes its done signal |
| `generate-docs.js` | `by-element.json` is written or modified | Regenerates README mapping table and all 17 `by-skill/*.json` slices from the source-of-truth registry |
| `report-ts-error.js` | Any `.tsx` in `react-app/src/` is written | Receives `tsc --noEmit` output piped in, parses file + line number, maps error back to originating converter skill, appends to `validation-report.json` |

---

### The Sentinel File Pattern

Every converter agent in Phase 3 writes a sentinel file when it completes successfully:

```
compiler/orchestrator/signals/{skill-name}.done
```

Examples:
```
compiler/orchestrator/signals/skill-charts-xy.done
compiler/orchestrator/signals/skill-widgets.done
compiler/orchestrator/signals/skill-data.done
```

`check-all-complete.js` runs whenever any `*.done` file is written. It reads `skills_required` from `build-plan.json`, checks whether a corresponding `.done` file exists for each, and spawns the Composer only when the set is complete. This is the Join step of the Fork-Join pattern — clean, file-based, no polling required.

The Composer writes `compiler/orchestrator/composer.done` on completion, which triggers `trigger-validator.js`.

---

### The Early TypeScript Validation Hook

The last hook in the chain fires on every `.tsx` write to `react-app/src/`:

```
npx tsc --noEmit "$TOOL_INPUT_FILE_PATH" 2>&1 | node compiler/orchestrator/report-ts-error.js
```

This provides **per-file early validation** — TypeScript errors are caught immediately when a converter writes each component, not only during the Phase 5 full-suite validation. `report-ts-error.js` parses the tsc output, maps the error to the originating skill, and appends it to `validation-report.json` so the Validator agent (Phase 5) has a pre-populated error list to work through.

---

### Complete `.claude/settings.json` mcpServers Block

```json
{
  "mcpServers": {
    "snowflake": {
      "command": "node",
      "args": ["compiler/mcp/snowflake-server.js"],
      "env": {
        "SNOWFLAKE_ACCOUNT": "${SNOWFLAKE_ACCOUNT}",
        "SNOWFLAKE_USER": "${SNOWFLAKE_USER}",
        "SNOWFLAKE_PASSWORD": "${SNOWFLAKE_PASSWORD}"
      }
    },
    "filesystem": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-filesystem", "."]
    },
    "gemini-reviewer": {
      "command": "node",
      "args": ["compiler/mcp/gemini-reviewer.js"],
      "env": {
        "GEMINI_API_KEY": "${GEMINI_API_KEY}"
      }
    }
  }
}
```

All three MCP servers must be running for a full compilation session. Snowflake MCP is required for Phase 0 (`skill-data-model`) and Phase 3 `skill-connections`. Filesystem MCP is used by the trigger layer and the Validator. Gemini Reviewer MCP is available to all agents throughout the session but only called on trigger conditions.

---

## 9. Execution Phases (A through E)

The plan executes in five sequential phases. Within each phase, independent work is parallelized across agent groups. No phase starts until the previous phase's foundational outputs exist.

```
Phase A: Foundation          (sequential — 2 steps)
Phase B: Skills + Templates  (parallel — 6 agent groups)
Phase C: Agents + Hooks      (parallel — 2 agent groups)
Phase D: Gemini MCP          (single agent)
Phase E: Verification        (read-only checks)
```

---

### Phase A: Foundation (Sequential)

Must complete before any other phase. Creates the directory structure and the registry. Every downstream artifact depends on these two outputs.

#### A1: Directory Scaffolding

**Tool:** Bash + Write (main session)

Creates the following empty directory structure:

```
compiler/
  orchestrator/         ← scripts added in Phase C
  skills/               ← skill files added in Phase B
  agents/               ← agent files added in Phase C
  registry/
    by-skill/           ← populated in A2
    templates/
      charts/           ← stubs added in Phase B
      widgets/
      data/
      layout/
      text/
      media/
      status/
      state/
      connections/
      chat/
  mcp/                  ← configs added in Phase C/D
streamlit/              ← user drops .py files here
react-app/src/
  app/ pages/ widgets/ features/ entities/ shared/
.claude/
  skills/               ← symlink target for skill files
```

#### A2: Registry — `by-element.json` + 17 `by-skill/*.json` Files

**Agent:** Sonnet 4.6 (single, foreground)  
**Context injection:** CLAUDE.md + README "Complete Streamlit → Skill Mapping" section  
**Output:** 19 files total (1 primary index + 17 per-skill slices + 1 generated by generate-docs.js)

The agent writes `compiler/registry/by-element.json` with ~85 element entries (top-80% coverage), then derives and writes all 17 `by-skill/*.json` slice files.

Output files (19 total):
- `compiler/registry/by-element.json`
- `compiler/registry/by-skill/skill-text.json`
- `compiler/registry/by-skill/skill-data.json`
- `compiler/registry/by-skill/skill-widgets.json`
- `compiler/registry/by-skill/skill-media.json`
- `compiler/registry/by-skill/skill-layout.json`
- `compiler/registry/by-skill/skill-chat.json`
- `compiler/registry/by-skill/skill-status.json`
- `compiler/registry/by-skill/skill-state.json`
- `compiler/registry/by-skill/skill-connections.json`
- `compiler/registry/by-skill/skill-charts-xy.json`
- `compiler/registry/by-skill/skill-charts-bar.json`
- `compiler/registry/by-skill/skill-charts-scatter.json`
- `compiler/registry/by-skill/skill-charts-radial.json`
- `compiler/registry/by-skill/skill-charts-geo.json`
- `compiler/registry/by-skill/skill-charts-network.json`
- `compiler/registry/by-skill/skill-charts-spec.json`
- `compiler/registry/by-skill/skill-data-model.json`

---

### Phase B: Skills + Template Stubs (Parallel — 6 Agent Groups)

All 6 groups run simultaneously in background. Each group writes its skill files to `compiler/skills/` and its template stubs to `compiler/registry/templates/`.

#### Skill File Format (Standard for All 17)

Every skill file uses this YAML frontmatter + body structure:

```markdown
---
name: skill-charts-xy
version: 1.0
model: opus-4-7
elements: [st.line_chart, st.area_chart]
fsd_layer: widgets
registry_slice: compiler/registry/by-skill/skill-charts-xy.json
---

## Purpose
[What this skill does]

## Input — Build Plan Section
[What to read from build-plan.json for this skill]

## Conversion Patterns
[Per-element conversion instructions with TypeScript/React code examples]

## Output — File Writing
[What files to write, naming conventions, FSD placement]

## Hook Signal
[What sentinel file to write on completion: compiler/orchestrator/signals/{skill}.done]

## Gemini Review Trigger
[Conditions under which to call gemini_review before finalizing output]
```

#### Template Stub Format (Standard for All ~85 `.tsx` Stubs)

```tsx
// compiler/registry/templates/{category}/{ComponentName}.tsx
// Template for: st.{element_name}
// Skill: skill-{name}
// FSD Layer: {layer}
// React Target: {reactTarget}
// TODO: Implement conversion pattern from skill-{name}.md
// Props interface, imports, and component shell go here

import React from 'react';

interface {ComponentName}Props {
  // TODO: derive from Streamlit element props
}

export function {ComponentName}({}: {ComponentName}Props) {
  // TODO: implement using {reactTarget}
  return null;
}
```

Stubs are intentionally minimal — they exist as placeholder targets that establish file path, naming, FSD layer placement, and props interface skeleton. They are filled in by converter agents during actual compilation runs.

---

#### Group B1 — Opus 4.7: Chart Skills (Heavy Visx)

**Skills:** `skill-charts-xy.md`, `skill-charts-bar.md`, `skill-charts-spec.md`  
**Templates:** `templates/charts/LineChart.tsx`, `AreaChart.tsx`, `BarChart.tsx`, `BarGroupChart.tsx`, `BarStackChart.tsx`  
**Context:** README chart architecture section + Visx XYChart API patterns + registry slices for these 3 skills

Key skill outputs:

- **`skill-charts-xy.md`**: XYChart + LineSeries/AreaSeries, scale type selection (`scaleTime` vs `scaleLinear`), multi-series by color param, `ParentSize` responsive wrapper, Tooltip, Legend
- **`skill-charts-bar.md`**: `scaleBand` categorical x-axis, BarGroup vs BarStack decision logic, horizontal bar variant, `GroupedBarChart` vs `StackedBarChart` templates
- **`skill-charts-spec.md`**: Vega-Lite JSON parser, Plotly figure dict parser, matplotlib AST analyzer, `ChartIntent` output schema, routing table to skills 10–15

---

#### Group B2 — Opus 4.7: Data + Widgets (Heaviest Element Counts)

**Skills:** `skill-data.md`, `skill-widgets.md`  
**Templates:** `templates/data/Dataframe.tsx`, `DataEditor.tsx`, `MetricCard.tsx`, `StaticTable.tsx`, `JsonView.tsx` + `templates/widgets/` (25 stub files)  
**Context:** README data architecture + LCAG micro-cube pattern + React Hook Form + Zod patterns

Key skill outputs:

- **`skill-data.md`**: TanStack Table column defs, TanStack Virtual row virtualization, cell rendering per Streamlit column type, editable cells for `st.data_editor`, DuckDB-WASM integration note for cross-filter
- **`skill-widgets.md`**: React Hook Form `useController` pattern for each of 26 widgets, Zod schema per widget type, React Aria accessibility wrappers, form submit handling

---

#### Group B3 — Opus 4.7: Connections + Data Model (Snowflake MCP Integration)

**Skills:** `skill-connections.md`, `skill-data-model.md`  
**Templates:** `templates/connections/SnowflakeQueryHook.ts`, `SecretsConfig.ts` + no templates for data-model (assessment only)  
**Context:** README data architecture, LCAG pattern, star schema standard, Snowflake MCP tools, TanStack Query hook generation patterns

Key skill outputs:

- **`skill-connections.md`**: How to call Snowflake MCP tools, TypeScript interface generation from schema, TanStack Query hook template with correct generics, env var pattern for secrets
- **`skill-data-model.md`**: LCAG computation algorithm, star schema validation rules, feasibility threshold checks, `data-model-assessment.json` output schema, when to call `gemini_review` (on warn/fail)

---

#### Group B4 — Sonnet 4.6: Remaining Chart Skills

**Skills:** `skill-charts-scatter.md`, `skill-charts-radial.md`, `skill-charts-geo.md`, `skill-charts-network.md`  
**Templates:** `templates/charts/ScatterPlot.tsx`, `PieChart.tsx`, `DonutChart.tsx`, `PointMap.tsx`, `DeckGLMap.tsx`, `NetworkGraph.tsx`  
**Context:** Registry slices for each skill + concise Visx/react-map-gl/deck.gl/react-flow API notes

---

#### Group B5 — Sonnet 4.6: UI + State Skills

**Skills:** `skill-layout.md`, `skill-text.md`, `skill-status.md`, `skill-state.md`  
**Templates:** `templates/layout/` (9 stubs), `templates/text/` (8 stubs), `templates/status/` (8 stubs), `templates/state/` (4 stubs)  
**Context:** Registry slices + NextUI component API, Sonner, Zustand, TanStack Query, nuqs

---

#### Group B6 — Sonnet 4.6: Media + Chat Skills

**Skills:** `skill-media.md`, `skill-chat.md`  
**Templates:** `templates/media/` (5 stubs), `templates/chat/` (3 stubs)  
**Context:** Registry slices for both skills + EventSource/ReadableStream streaming patterns

---

### Phase C: Agent Definitions + Hooks Infrastructure (Parallel — 2 Groups)

Runs after Phase B completes. Skills must exist before agent definitions reference them.

#### Group C1 — Sonnet 4.6: Agent Definitions

**Output files:**

- **`compiler/agents/analyzer.md`**: AST parser agent — reads `streamlit/*.py`, calls Snowflake MCP for column types, writes `conversion-manifest.json`. Includes Python `ast` module parsing patterns for `st.*` call detection, prop extraction, and data source identification.
- **`compiler/agents/planner.md`**: Build plan agent — reads `conversion-manifest.json` + `by-element.json`, groups by skill, resolves templates and FSD layers, writes `build-plan.json` with `skills_required` array.
- **`compiler/agents/composer.md`**: Assembly agent — reads all Phase 3 `.tsx` outputs, constructs FSD page component tree, wires Zustand providers and TanStack `QueryClientProvider`, writes `app/` and `pages/` layers.
- **`compiler/agents/validator.md`**: Validation agent — runs `tsc --noEmit` on `react-app/src/`, parses TypeScript errors to file + line, maps back to originating converter skill, writes `validation-report.json` with targeted re-run instructions.

---

#### Group C2 — Sonnet 4.6: Hooks + Orchestrator Scripts

**Output files (`.claude/settings.json` + 9 orchestrator scripts + 2 MCP stub configs):**

All orchestrator scripts are thin Node.js wrappers that spawn Claude agents. They contain no conversion logic — all intelligence stays inside the Claude agents, not in Node.js.

- **`trigger.js`**: Entry point — validates file path matches `streamlit/*.py`, spawns Phase 0 agent
- **`trigger-phase0.js`**: Spawns Data Model agent (Opus 4.7) with data-model skill
- **`trigger-analyzer.js`**: Spawns Analyzer agent after assessment passes
- **`trigger-planner.js`**: Spawns Planner agent after manifest exists
- **`trigger-converters.js`**: Reads `skills_required` from `build-plan.json`, spawns one background agent per skill (correct model per skill entry)
- **`check-all-complete.js`**: Checks if all expected `.done` signals exist, spawns Composer when complete
- **`trigger-validator.js`**: Spawns Validator after Composer writes `composer.done`
- **`generate-docs.js`**: Regenerates README mapping table + `by-skill/` slices from `by-element.json`
- **`report-ts-error.js`**: Parses `tsc` output, maps error to skill, writes to `validation-report.json`

MCP stub configs:
- **`compiler/mcp/snowflake.json`**: Stub with env var placeholders for `SNOWFLAKE_ACCOUNT`, `SNOWFLAKE_USER`, `SNOWFLAKE_PASSWORD`, `SNOWFLAKE_WAREHOUSE`, `SNOWFLAKE_DATABASE`, `SNOWFLAKE_SCHEMA`
- **`compiler/mcp/filesystem.json`**: Stub pointing to project root

---

### Phase D: Gemini Reviewer MCP Server

#### D1 — Sonnet 4.6: `compiler/mcp/gemini-reviewer.js`

A single agent writes the complete Node.js MCP server implementing the Model Context Protocol. The server exposes both `gemini_review` and `gemini_deep_research` tools to all Claude agents in the session.

See [Section 6](#6-gemini-reviewer-mcp-integration) for the complete specification of both tools.

---

### Phase E: Verification (Read-Only)

After all phases complete, run the 8 verification commands in [Section 14](#14-verification-checklist). Phase E makes no writes — it only reads and counts.

---

## 10. Complete File Inventory

The first-pass infrastructure produces 57 primary files plus approximately 85 template stubs.

### Skills (17 files) — `compiler/skills/`

```
compiler/skills/
  skill-text.md
  skill-data.md
  skill-widgets.md
  skill-media.md
  skill-layout.md
  skill-chat.md
  skill-status.md
  skill-state.md
  skill-connections.md
  skill-data-model.md
  skill-charts-xy.md
  skill-charts-bar.md
  skill-charts-scatter.md
  skill-charts-radial.md
  skill-charts-geo.md
  skill-charts-network.md
  skill-charts-spec.md
```

### Agent Definition Files (4 files) — `compiler/agents/`

```
compiler/agents/
  analyzer.md
  planner.md
  composer.md
  validator.md
```

### Registry Files (19 files) — `compiler/registry/`

```
compiler/registry/by-element.json
compiler/registry/by-skill/
  skill-text.json
  skill-data.json
  skill-widgets.json
  skill-media.json
  skill-layout.json
  skill-chat.json
  skill-status.json
  skill-state.json
  skill-connections.json
  skill-data-model.json
  skill-charts-xy.json
  skill-charts-bar.json
  skill-charts-scatter.json
  skill-charts-radial.json
  skill-charts-geo.json
  skill-charts-network.json
  skill-charts-spec.json
```

### Template Stub `.tsx` Files (~85 files) — `compiler/registry/templates/`

```
compiler/registry/templates/
  charts/    ~11 files
    LineChart.tsx
    AreaChart.tsx
    BarChart.tsx
    BarGroupChart.tsx
    BarStackChart.tsx
    ScatterPlot.tsx
    PieChart.tsx
    DonutChart.tsx
    PointMap.tsx
    DeckGLMap.tsx
    NetworkGraph.tsx

  widgets/   ~25 files
    Button.tsx
    LinkButton.tsx
    DownloadButton.tsx
    FormSubmitButton.tsx
    MenuButton.tsx
    Checkbox.tsx
    Toggle.tsx
    Radio.tsx
    SelectBox.tsx
    MultiSelect.tsx
    Pills.tsx
    SegmentedControl.tsx
    Feedback.tsx
    Slider.tsx
    SelectSlider.tsx
    TextInput.tsx
    NumberInput.tsx
    TextArea.tsx
    DateInput.tsx
    DatetimeInput.tsx
    TimeInput.tsx
    ColorPicker.tsx
    FileUploader.tsx
    AudioInput.tsx
    CameraInput.tsx

  data/      ~5 files
    Dataframe.tsx
    DataEditor.tsx
    MetricCard.tsx
    StaticTable.tsx
    JsonView.tsx

  layout/    ~9 files
    Columns.tsx
    Tabs.tsx
    Expander.tsx
    Sidebar.tsx
    Container.tsx
    Empty.tsx
    Popover.tsx
    Dialog.tsx
    Space.tsx

  text/      ~8 files
    Title.tsx
    Header.tsx
    Subheader.tsx
    Markdown.tsx
    Badge.tsx
    Caption.tsx
    Code.tsx
    Latex.tsx

  media/     ~5 files
    Image.tsx
    Logo.tsx
    Audio.tsx
    Video.tsx
    Pdf.tsx

  status/    ~8 files
    Progress.tsx
    Spinner.tsx
    Toast.tsx
    Success.tsx
    Info.tsx
    Warning.tsx
    Error.tsx
    Exception.tsx

  state/     ~4 files
    SessionState.tsx
    CacheData.tsx
    Fragment.tsx
    QueryParams.tsx

  connections/ ~3 files
    SnowflakeQueryHook.ts
    SecretsConfig.ts
    SqlQueryHook.ts

  chat/      ~3 files
    ChatMessage.tsx
    ChatInput.tsx
    WriteStream.tsx
```

### Orchestrator Scripts (9 files) — `compiler/orchestrator/`

```
compiler/orchestrator/
  trigger.js
  trigger-phase0.js
  trigger-analyzer.js
  trigger-planner.js
  trigger-converters.js
  check-all-complete.js
  trigger-validator.js
  generate-docs.js
  report-ts-error.js
```

### MCP Server + Configs (3 files) — `compiler/mcp/`

```
compiler/mcp/
  gemini-reviewer.js      ← Node.js MCP server (full implementation)
  snowflake.json          ← stub with env var placeholders
  filesystem.json         ← stub pointing to project root
```

### Config (1 file)

```
.claude/settings.json
```

---

## 11. React App Tech Stack

Every library in the generated React app, with purpose and rationale for why it was chosen.

| Library | Version | Purpose | Rationale |
|---|---|---|---|
| **Vite** | Latest | Build tool, dev server | Lightest container footprint for Snowpark; sub-second HMR in dev; no SSR overhead needed |
| **React** | 18 | UI framework | Concurrent features (Suspense, Transitions) needed for streaming chat and progressive loading |
| **TypeScript** | 5+ | Type safety | All generated components are fully typed; TypeScript errors are the compiler's quality gate |
| **Zustand** | Latest | Client state management | Minimal boilerplate, fine-grained subscriptions, no provider nesting hell; state split rule: client UI state only (never server data) |
| **TanStack Query v5** | v5 | Server state (Snowflake queries) | Handles Snowflake query lifecycle (loading, caching, refetch, pagination) declaratively; one LCAG query per page pattern |
| **TanStack Table** | v8 | `st.dataframe`, `st.table` | Sortable, filterable, paginated, column-resizable tables with full TypeScript column definition generics |
| **TanStack Virtual** | v3 | Large Snowflake result sets | Row virtualization; prevents DOM overload on 100k+ row result sets |
| **TanStack Router** | Latest | Client-side routing | Type-safe routes generated from Streamlit `st.navigation` / `st.Page` structure |
| **Visx** | Latest | All chart types | D3-primitive composability with React idioms; best performance/flexibility for data-heavy dashboards; every Streamlit chart compiles to a Visx component |
| **DuckDB-WASM** | Latest | Client-side cross-filtering | In-browser SQL engine; executes `WHERE` clauses against in-memory micro-cube in sub-100ms; replaces JavaScript `Array.filter()` for all cross-filter operations |
| **NextUI v2** | v2 | Component library | Accessible, dark-mode-ready; works in client-only Vite mode without Next.js; Tailwind CSS plugin for styling integration |
| **MagicUI** | Latest | Micro-interactions | Pre-built animated components that add polish without custom animation code; count-up numbers, shimmer text, animated cards |
| **Framer Motion** | Latest | Complex animations | Layout animations, gesture interactions, page transitions, confetti/snow particles for `st.balloons`/`st.snow` |
| **Tailwind CSS** | v3 | Styling | Utility-first; zero runtime CSS; pairs with NextUI's Tailwind plugin; only styling method — no CSS modules, no inline styles |
| **React Hook Form** | Latest | Form state management | All `st.form` widgets compile to React Hook Form `useController`; type-safe validation colocated with component |
| **Zod** | Latest | Schema validation | Per-widget Zod schema (`z.string()`, `z.number().min().max()`, etc.) generated from Streamlit widget params |
| **React Aria (Adobe)** | Latest | Accessibility | WCAG-compliant accessible primitives under React Hook Form for all input widgets; keyboard navigation, ARIA attributes |
| **Sonner** | Latest | Toast notifications | `st.success`, `st.error`, `st.warning`, `st.info`, `st.toast` → Sonner; stacked, auto-dismissing, action buttons |
| **AutoAnimate** | Latest | Layout animations | Single `useAutoAnimate()` hook; zero animation config; `st.expander` open/close, list reorders |
| **nuqs** | Latest | URL state sync | `st.query_params` → `nuqs useQueryState`; makes filtered dashboard views shareable via URL params |
| **cmdk** | Latest | Command palette | Power-user navigation between pages, triggering actions; analogous to Streamlit's keyboard navigation |
| **Lucide React** | Latest | Icons | Consistent 24px icon set; tree-shakeable; used across all UI for page icons, widget icons |
| **Embla Carousel** | Latest | Image galleries / media | `st.image` with list of images → Embla Carousel; smooth, accessible carousels |
| **react-map-gl** | Latest | Geo charts (`st.map`) | MapLibre GL tile rendering; free tiles by default; lat/lon scatter maps |
| **deck.gl** | Latest | Advanced geo (`st.pydeck_chart`) | HexagonLayer, ScatterplotLayer, ArcLayer; parses PyDeck layer configuration |
| **react-flow** | Latest | Network charts (`st.graphviz_chart`) | DAG/graph layout, node-edge data model, drag-to-reposition; parses DOT language graph definitions |
| **react-pdf** | Latest | PDF viewer (`st.pdf`) | Paginated PDF viewer with page navigation |
| **ReactMarkdown** | Latest | Markdown rendering (`st.markdown`) | GitHub-flavored markdown via `remark-gfm`; tables, task lists, inline code |
| **react-syntax-highlighter** | Latest | Code blocks (`st.code`) | Prism-based language-aware code blocks with copy button |
| **react-katex** | Latest | LaTeX math (`st.latex`) | KaTeX math rendering inline or block |
| **react-json-view** | Latest | JSON display (`st.json`) | Collapsible JSON tree with syntax highlighting |
| **react-colorful** | Latest | Color picker (`st.color_picker`) | Hex color output; popover trigger with swatch preview |
| **react-dropzone** | Latest | File upload (`st.file_uploader`) | Single or multiple files; type filtering; drag-and-drop zone |
| **Feature-Sliced Design** | Pattern (not a library) | Code architecture | Enforces layer boundaries (`app → pages → widgets → features → entities → shared`) that map cleanly to Streamlit's page/widget/element hierarchy; each layer may only import from layers below it |

**FSD Import Rule:** `pages → widgets → features → entities → shared`. Cross-slice imports within the same layer are forbidden. This rule is enforced by the Validator agent's tsc checks.

---

## 12. Data Architecture

### Star Schema Standard

All data models feeding the compiled React app must conform to a star schema (or constellation of star schemas for multi-fact-table pages).

**Fact tables:** Contain numeric measures only (revenue, quantity, duration, count) plus foreign keys to dimension tables. As narrow as possible — no embedded dimension attributes, no redundant columns. Named for the business event: `fct_orders`, `fct_sessions`, `fct_inventory_snapshots`.

**Dimension tables:** Contain descriptive attributes for a single business entity. Standardized and reused across fact tables — one `dim_date`, one `dim_customer`, one `dim_product`. Surrogate key as primary key; natural/business keys stored as attributes. Named `dim_*` by convention.

**What narrow means in practice:**

```
❌ Wide denormalized table (avoid):
fct_sales(date, region, region_name, region_manager, product, product_category,
          product_subcategory, customer, customer_tier, revenue, units)

✅ Star schema (correct):
fct_sales(date_key, region_key, product_key, customer_key, revenue, units)
dim_date(date_key, date, month, quarter, year, is_weekend)
dim_region(region_key, region_code, region_name, region_manager)
dim_product(product_key, product_name, category, subcategory)
dim_customer(customer_key, customer_name, tier)
```

---

### LCAG Definition and Calculation

The **Lowest Common Aggregation Grain (LCAG)** for a page is the set of dimension columns that satisfies every chart on that page simultaneously at its most granular display level. It is the union of all dimension columns across all queries on a page, resolved to the finest grain required by any single chart.

**Example — Sales Dashboard page with three charts:**

| Chart | Display Grain | Dimensions Required |
|---|---|---|
| Revenue by month (line chart) | Month | `dim_date.month`, `dim_date.year` |
| Revenue by region (bar chart) | Region | `dim_region.region_name` |
| Revenue by product × region (scatter) | Product + Region | `dim_product.product_name`, `dim_region.region_name` |

LCAG = union of all required dimensions at the finest grain: `dim_date.date` (day-level, for month roll-up) + `dim_region.region_name` + `dim_product.product_name`

The LCAG query:

```sql
SELECT
  d.date,
  d.month,
  d.year,
  r.region_name,
  p.product_name,
  SUM(f.revenue)  AS revenue,
  SUM(f.units)    AS units
FROM fct_sales f
JOIN dim_date    d ON f.date_key    = d.date_key
JOIN dim_region  r ON f.region_key  = r.region_key
JOIN dim_product p ON f.product_key = p.product_key
GROUP BY d.date, d.month, d.year, r.region_name, p.product_name
```

This single query feeds all three charts. Cross-filtering happens client-side with no new Snowflake queries.

---

### Micro-Cube Pattern

A **micro-cube** is the LCAG dataset for a single page, fetched once on page load and cached by TanStack Query.

```
Snowflake Star Schema
        │
        │  One LCAG query per page (on page load)
        ▼
TanStack Query Cache  ←── micro-cube for this page lives here
        │
        │  Zustand filter state changes trigger client-side re-filter
        ▼
DuckDB-WASM           ←── SQL engine runs filter queries against cached micro-cube
        │
        │  Filtered result slices
        ▼
Visx Charts / TanStack Tables   ←── all charts re-render from filtered data
```

**Cross-filter sequence:**

```
User clicks "US" on region bar chart
  → Zustand: setFilter({ region: 'US' })
  → useFilteredData hook rebuilds SQL WHERE clause
  → DuckDB-WASM: SELECT ... FROM micro_cube WHERE region_name = 'US'
  → All Visx charts receive new filtered result slice
  → Re-render completes in < 100ms
```

---

### Sub-3-Second Performance Target Breakdown

| Phase | Target | Mechanism |
|---|---|---|
| Initial page LCAG query (Snowflake) | < 2.5s | Snowflake warehouse sizing + clustering keys on dimension foreign keys |
| TanStack Query hydration | < 100ms | JSON parse + DuckDB-WASM table load |
| Cross-filter (client-side DuckDB) | < 100ms | DuckDB-WASM SQL on in-memory table |
| Drill-down Snowflake query | < 2.5s | Finer-grain LCAG query with pre-applied filters as WHERE predicates |

---

### `skill-data-model` Feasibility Thresholds

| Metric | Pass | Warn | Fail |
|---|---|---|---|
| LCAG row count | < 500k | 500k – 2M | > 2M |
| Estimated LCAG query time | < 2.5s | 2.5s – 5s | > 5s |
| Micro-cube memory (client) | < 100 MB | 100 – 300 MB | > 300 MB |
| Dimension cardinality (any single dim) | < 5k | 5k – 50k | > 50k |
| Star schema compliance | Pass | Partial (denormalization detected) | Fail (flat table) |

When any metric is `warn`, the skill produces actionable recommendations and compilation continues with warnings attached to the assessment. When any metric is `fail`, **compilation halts** and the pipeline does not proceed until the data model is resolved. The `fail` threshold exists because generating a React app on top of a data model that would produce 7-second load times or 580 MB client-side memory usage is not useful output.

---

### `data-model-assessment.json` Schema

```json
{
  "assessed_at": "2026-05-18T00:00:00Z",
  "pages": {
    "page_name": {
      "feasibility": "pass | warn | fail",
      "lcag": {
        "dimensions": ["string"],
        "measures": ["string"],
        "estimated_rows": "number",
        "estimated_mb": "number",
        "estimated_query_ms": "number"
      },
      "lcag_sql": "string — the generated LCAG query for this page",
      "star_schema": {
        "fact_tables": ["string"],
        "dimension_tables": ["string"],
        "compliance": "pass | partial | fail",
        "warnings": ["string"]
      },
      "snowflake_optimizations": ["string"],
      "warnings": ["string"],
      "recommendations": ["string"]
    }
  },
  "global": {
    "star_schema_compliance": "pass | partial | fail",
    "shared_dimensions": ["string"],
    "cross_page_filter_compatible": "boolean"
  }
}
```

---

## 13. Cost Estimate

This estimate covers the cost of generating all 57 infrastructure files + ~85 template stubs using Claude.

### Token and Cost Breakdown by Group

| Group | Model | Description | Input Tokens | Output Tokens | Est. Cost |
|---|---|---|---|---|---|
| B1 | Opus 4.7 | `skill-charts-xy`, `skill-charts-bar`, `skill-charts-spec` + 5 chart templates | ~22,000 | ~8,500 | ~$1.03 |
| B2 | Opus 4.7 | `skill-data`, `skill-widgets` + 30 widget/data templates | ~22,000 | ~6,500 | ~$0.87 |
| B3 | Opus 4.7 | `skill-connections`, `skill-data-model` + connection templates | ~21,000 | ~6,500 | ~$0.83 |
| Subtotal Opus | Opus 4.7 | 3 groups, 7 skills | ~65,000 | ~21,500 | **~$2.59** |
| A2 | Sonnet 4.6 | Registry generation (by-element.json + 17 by-skill slices) | ~8,000 | ~4,000 | ~$0.07 |
| B4 | Sonnet 4.6 | `skill-charts-scatter`, `skill-charts-radial`, `skill-charts-geo`, `skill-charts-network` + 6 templates | ~10,000 | ~4,500 | ~$0.09 |
| B5 | Sonnet 4.6 | `skill-layout`, `skill-text`, `skill-status`, `skill-state` + 29 templates | ~14,000 | ~6,300 | ~$0.12 |
| B6 | Sonnet 4.6 | `skill-media`, `skill-chat` + 8 templates | ~6,000 | ~2,100 | ~$0.05 |
| C1 | Sonnet 4.6 | 4 agent definition files (analyzer, planner, composer, validator) | ~9,000 | ~4,000 | ~$0.08 |
| C2 | Sonnet 4.6 | `.claude/settings.json` + 9 orchestrator scripts + 2 MCP stubs | ~9,000 | ~4,000 | ~$0.08 |
| D1 | Sonnet 4.6 | `gemini-reviewer.js` full MCP server implementation | ~4,000 | ~2,500 | ~$0.05 |
| Subtotal Sonnet | Sonnet 4.6 | 7 groups | ~60,000 | ~27,400 | **~$0.59** |
| **Total (base)** | | | **~125,000** | **~48,900** | **~$3.18** |
| With 40% input caching (Sonnet groups) | | Prompt caching on repeated CLAUDE.md + README context | —60% of Sonnet input | — | **~$2.80–$3.00** |

**Final estimated range: ~$2.80–$3.18**

The Sonnet groups all inject the same CLAUDE.md and README context, making them strong candidates for prompt caching. The Opus groups receive more varied context (registry slices, API documentation) so caching savings are lower.

---

## 14. Verification Checklist

Run these 8 commands after all phases complete to verify the infrastructure is correct. All commands should be run from the project root (`STREAMLIT_REACT_COMPILER/`).

```bash
# 1. Verify skill file count
ls compiler/skills/ | wc -l
# Expected output: 17

# 2. Verify registry element count
node -e "const r=require('./compiler/registry/by-element.json'); console.log(Object.keys(r).length)"
# Expected output: ~85

# 3. Verify by-skill slice count
ls compiler/registry/by-skill/ | wc -l
# Expected output: 17 (one per skill, includes skill-data-model)

# 4. Verify settings.json is valid JSON
node -e "JSON.parse(require('fs').readFileSync('.claude/settings.json','utf8'))"
# Expected output: no error, exits with code 0

# 5. Verify orchestrator script count
ls compiler/orchestrator/*.js | wc -l
# Expected output: 9

# 6. Verify agent definition count
ls compiler/agents/ | wc -l
# Expected output: 4

# 7. Verify MCP file count
ls compiler/mcp/ | wc -l
# Expected output: 3 (gemini-reviewer.js + snowflake.json + filesystem.json)

# 8. Verify template stub count
find compiler/registry/templates -name "*.tsx" | wc -l
# Expected output: ~85
```

If any count is wrong:

- **Less than expected**: The corresponding agent group did not complete fully. Re-run that group (Phase B is parallelized, so you can re-run only the failing group).
- **More than expected**: A duplicate file was written. Check for typos in file paths within the generating agent's output.
- **JSON parse error on settings.json**: The hooks JSON is malformed. This will prevent any compilation from starting. Open `.claude/settings.json` and validate the structure against Section 8.

---

## 15. Next Steps After This Pass

The infrastructure build described in this document produces the skeleton of a runnable compiler. The following steps activate it on real workloads.

### 1. Test on a Synthetic Streamlit Example (`st.line_chart` First)

Create a minimal test case in `streamlit/test_line.py`:

```python
import pandas as pd
import streamlit as st

df = pd.DataFrame({
    "col1": list(range(20)) * 3,
    "col2": [float(i) * 1.5 for i in range(60)],
    "col3": ["a"] * 20 + ["b"] * 20 + ["c"] * 20,
})

st.line_chart(df, x="col1", y="col2", color="col3")
```

Write this file via Claude Code to trigger the PostToolUse hook. Verify that:

- `data-model-assessment.json` is written (Phase 0)
- `conversion-manifest.json` is written (Phase 1) with `st.line_chart` detected
- `build-plan.json` is written (Phase 2) with `skills_required: ["skill-charts-xy"]`
- `react-app/src/widgets/` contains a `LineChart` component directory (Phase 3)
- `compiler/orchestrator/signals/skill-charts-xy.done` exists
- Composer runs and writes `react-app/src/pages/` (Phase 4)
- Validator runs `tsc --noEmit` and reports pass or fixable errors (Phase 5)

`st.line_chart` is the right first test because it exercises the full pipeline without touching any of the hard path — no form state, no Snowflake MCP calls (inline data), no spec parsing.

### 2. Validate `skill-data-model` Against a Real Snowflake Schema

Configure real Snowflake credentials in `.env`:

```
SNOWFLAKE_ACCOUNT=your-account.region
SNOWFLAKE_USER=your-username
SNOWFLAKE_PASSWORD=your-password
SNOWFLAKE_WAREHOUSE=your-warehouse
SNOWFLAKE_DATABASE=your-database
SNOWFLAKE_SCHEMA=your-schema
```

Create a test Streamlit app that uses `st.connection` to run a real query against your Snowflake data. Run `skill-data-model` manually and inspect `data-model-assessment.json`. Verify that:

- The LCAG is correctly computed for your schema
- The feasibility score is `pass` for your expected workload
- The generated `lcag_sql` is syntactically correct Snowflake SQL
- The star schema compliance check correctly identifies your fact and dimension tables

If feasibility is `warn`, follow the recommendations in `data-model-assessment.json` before proceeding. The `warn` state is actionable — it means "here is what to fix" not "compilation cannot proceed."

### 3. Fill In Template Stubs as Each Element Is First Encountered

Template stubs are intentionally skeletal — they are placeholder targets. When a converter agent first encounters an element in a real app, it fills in the stub with the actual implementation. After a few compilation runs, the templates will accumulate working patterns.

Do not fill in templates manually unless you are debugging a specific conversion failure. Let the converter agents populate them through real compilation runs — the implementations they generate are informed by the actual props and data sources of real Streamlit apps, which is more valuable than hypothetical implementations.

### 4. Add Excluded Registry Elements as They Appear

When a Streamlit app uses an element that is not in the top-80% registry (see Section 7), add it:

1. Add an entry to `compiler/registry/by-element.json` with the correct `skill`, `fsdLayer`, `template`, `reactTarget`, `category`, and `tags`
2. Add a template stub `.tsx` to the appropriate `compiler/registry/templates/` subdirectory
3. Run `node compiler/orchestrator/generate-docs.js` to sync the README and `by-skill/` slices

Priority additions (most likely to appear in real Snowflake Streamlit apps, ordered by expected frequency):

1. `st.html` — used frequently for custom callouts and embedded content
2. `st.echo` — common in demo/documentation apps
3. `st.balloons` — used in onboarding flows and completion states
4. `st.snow` — seasonal; may appear in holiday-themed dashboards
5. `st.components.v1.html` — common passthrough for chart libraries not in Streamlit's native set

### 5. Configure Real Snowflake Credentials in `.env`

Copy the following to a `.env` file in the project root (this file is gitignored):

```
SNOWFLAKE_ACCOUNT=
SNOWFLAKE_USER=
SNOWFLAKE_PASSWORD=
SNOWFLAKE_WAREHOUSE=
SNOWFLAKE_DATABASE=
SNOWFLAKE_SCHEMA=
GEMINI_API_KEY=
```

The `GEMINI_API_KEY` is needed for the Gemini Reviewer MCP server. Without it, the server starts but tool calls fail. It can be obtained from Google AI Studio (aistudio.google.com). All other variables are Snowflake connection details from your Snowflake account settings.

The Snowflake MCP server reads these variables at startup via the `env` block in `.claude/settings.json`. They are never hardcoded in any source file — all secret management flows through environment variables to `import.meta.env.VITE_*` in the generated React app.

---

*End of INITIALEXECUTION.md*

*This document was generated from the execution plan at `.claude/plans/sharded-sprouting-snail.md` on 2026-05-18.*  
*The plan file is the authoritative source for all phase-level decisions documented here.*  
*The registry at `compiler/registry/by-element.json` is the authoritative source for all element-level mappings.*
