# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Identity

This repository is an AI-driven compiler that converts Snowflake Streamlit webapps (Python) into production-grade Vite + React SPAs deployable in Snowpark Container Services. The compiler itself is an agentic Claude Code workflow — a collection of skills, sub-agent definitions, hooks, and a registry — not a traditional build tool. Input lives in `streamlit/`; generated output lives in `react-app/`.

---

## Repository Layout

```
STREAMLIT_REACT_COMPILER/
├── compiler/
│   ├── orchestrator/       # Pipeline entry point and phase coordination
│   ├── skills/             # 9 category-level Claude Code skill files
│   ├── agents/             # Sub-agent prompt definitions (Analyzer, Planner, Converter x9, Composer, Validator)
│   ├── registry/           # registry.json — Streamlit element → React component mapping
│   ├── templates/          # TypeScript/React component templates, one per element
│   └── mcp/                # MCP server configs (Snowflake, Filesystem)
├── streamlit/              # INPUT: Snowflake Streamlit .py source files
├── react-app/              # OUTPUT: Generated Vite + React SPA
│   └── src/
│       ├── app/            # FSD app layer: providers, router, global styles
│       ├── pages/          # FSD pages layer: route-level components
│       ├── widgets/        # FSD widgets layer: composite dashboard sections
│       ├── features/       # FSD features layer: user-interaction logic
│       ├── entities/       # FSD entities layer: business domain types and models
│       └── shared/         # FSD shared layer: ui/, api/, lib/, config/, types/
├── prompts/                # Freeform prompt scratch files
├── .claude/
│   ├── settings.json       # Hook configuration (PostToolUse compile trigger)
│   └── skills/             # Registered skill .md files
├── CLAUDE.md
└── README.md
```

---

## Compiler Pipeline (Phase 0 + 5 Phases)

Each compilation run is orchestrated through a pre-flight data assessment (Phase 0) followed by five sequential conversion phases. Phases 1–2 are serial; Phase 3 (conversion) runs agents in parallel per element category.

| Phase | Agent | Input | Output |
|---|---|---|---|
| 0 — Assess | Data Model (`skill-data-model`) | `streamlit/*.py` SQL + Snowflake MCP | `compiler/orchestrator/data-model-assessment.json` |
| 1 — Analyze | Analyzer | `streamlit/*.py` + `data-model-assessment.json` | `compiler/orchestrator/conversion-manifest.json` |
| 2 — Plan | Planner | `conversion-manifest.json` + `registry/by-element.json` | `compiler/orchestrator/build-plan.json` |
| 3 — Convert | One agent per skill (parallel) | `build-plan.json` section + skill file + by-skill slice | `react-app/src/{fsd-layer}/*.tsx` |
| 4 — Compose | Composer | All converter outputs | `react-app/src/app/`, `react-app/src/pages/` |
| 5 — Validate | Validator | Generated `react-app/src/` | Pass/fail; errors re-routed to Orchestrator |

**Phase 0 can halt compilation.** A `fail` feasibility score on any page (LCAG query > 5s, micro-cube > 300 MB, or star schema non-compliance) stops the pipeline and surfaces recommendations before any React code is generated.

**Agent communication is file-only.** Agents are stateless; they write artifacts and exit. This enables partial re-runs when only one element category changes.

---

## Skill Catalog

Skills are category-level (16 total) — not per-element. Element-specific behavior is driven by `registry.json` templates, not separate skill files. Chart skills are more granular than non-chart skills because the Visx (and mapping library) primitive families are architecturally unrelated across chart types.

**Non-chart skills (9):**

| Skill File | Streamlit Elements Covered | Primary React/Library Target |
|---|---|---|
| `skill-text.md` | Text elements, write/magic (~15 elements) | ReactMarkdown, react-syntax-highlighter, KaTeX, NextUI |
| `skill-data.md` | Data elements (6 elements) | TanStack Table + TanStack Virtual, react-json-view |
| `skill-widgets.md` | Input widgets + forms (26 elements) | React Hook Form + Zod + React Aria + NextUI |
| `skill-media.md` | Media elements (6 elements) | `<img>/<audio>/<video>`, react-pdf, Embla Carousel |
| `skill-layout.md` | Layouts, containers, navigation (13 elements) | NextUI layout, TanStack Router |
| `skill-chat.md` | Chat elements, write_stream (4 elements) | Role-based message bubbles, EventSource, React Suspense |
| `skill-status.md` | Status elements (10 elements) | Sonner, NextUI Progress/Spinner, Framer Motion particles |
| `skill-state.md` | Session state, caching, execution flow (8 elements) | Zustand, TanStack Query, nuqs |
| `skill-connections.md` | Connections, secrets, auth (8 elements) | TanStack Query hooks, Snowflake MCP, env vars |

**Chart skills (7) — split by Visx primitive family:**

| Skill File | Streamlit Elements | Visx / Library Target |
|---|---|---|
| `skill-charts-xy.md` | line_chart, area_chart | XYChart + LineSeries / AreaSeries |
| `skill-charts-bar.md` | bar_chart | XYChart + BarSeries / BarGroup / BarStack |
| `skill-charts-scatter.md` | scatter_chart | XYChart + GlyphSeries |
| `skill-charts-radial.md` | *(routed from spec)* pie/donut/sunburst | `@visx/shape` Pie, Arc |
| `skill-charts-geo.md` | map, pydeck_chart | react-map-gl, deck.gl |
| `skill-charts-network.md` | graphviz_chart | react-flow, `@visx/network` |
| `skill-charts-spec.md` | altair_chart, vega_lite_chart, plotly_chart, pyplot | Parser → ChartIntent → routes to above 6 skills |

**Data model skill (1) — pre-compilation assessment:**

| Skill File | Runs When | Output |
|---|---|---|
| `skill-data-model.md` | Phase 0 (before Analyze) or manual trigger | `data-model-assessment.json` — LCAG per page, star schema compliance, feasibility score, recommended Snowflake optimizations |

---

## React App Conventions

**State management split** — client UI state goes in Zustand; all server/async data goes through TanStack Query. Never put server data in Zustand.

**Data model** — all data fetching follows the LCAG micro-cube pattern: one TanStack Query per page fetches the Lowest Common Aggregation Grain dataset. Cross-filtering is handled client-side via DuckDB-WASM SQL queries against the cached micro-cube. No chart fires an individual Snowflake query at runtime unless it is a drill-down.

**Star schema rule** — `skill-connections` only generates TanStack Query hooks for LCAG queries validated by `skill-data-model`. Direct per-chart queries are not generated unless the data model assessment explicitly approves them.

**Charts** — all Streamlit chart elements compile to Visx. All charts on a page consume from the same micro-cube via `useCrossFilter()`, not from individual query hooks.

**FSD import rule** — layers may only import from layers below them: `pages → widgets → features → entities → shared`. Cross-slice imports within the same layer are forbidden.

**Styling** — Tailwind CSS utility classes only. No CSS modules, no inline styles.

**Forms** — all Streamlit input widgets that map to a form compile to React Hook Form with Zod schema validation.

---

## Hook-Driven Compilation Loop

Writing any `.py` file under `streamlit/` triggers the compilation pipeline via a PostToolUse hook defined in `.claude/settings.json`. The hook calls `compiler/orchestrator/trigger.js`, which reads the changed file, runs the 5-phase pipeline, and writes output to `react-app/src/`.

---

## MCP Integrations

**Snowflake MCP** (`compiler/mcp/snowflake.json`) — used during Phase 1 (Analyze) and Phase 3 (skill-connections). Reads live Snowflake table schemas and column types to generate typed TanStack Query hooks and TypeScript interfaces automatically.

**Filesystem MCP** (`compiler/mcp/filesystem.json`) — watches `streamlit/` for `.py` file changes and fires the PostToolUse hook trigger. Also provides the Validator agent read access to `react-app/src/` without needing Bash calls.

---

## React App Dev Commands

Run these from `react-app/`:

```bash
npm run dev          # Vite dev server (http://localhost:5173)
npm run build        # Production build → react-app/dist/
npm run preview      # Preview production build locally
npx tsc --noEmit     # TypeScript type check only (no emit)
npx vitest           # Run unit tests
npx vitest --ui      # Vitest UI
```
