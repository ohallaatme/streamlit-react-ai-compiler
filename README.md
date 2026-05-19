# Streamlit → React Compiler

An AI-driven agentic compiler that converts Snowflake Streamlit webapps (Python) into production-grade **Vite + React SPAs** deployed in **Snowpark Container Services**. The compiler is not a traditional build tool — it is an orchestrated Claude Code workflow: a pipeline of specialized sub-agents, category-level skills, file-system hooks, and MCP integrations that together function as a high-accuracy, modular "brain" for UI translation.

---

## Why This Exists

Streamlit excels at rapid data exploration but has fundamental ceilings: limited interactivity, no component composability, constrained styling, and a Python-only runtime. For data products hosted in Snowpark Container Services where performance, UX quality, and maintainability matter, React is the correct target. This compiler eliminates the manual rewrite cost by automating the translation at the element level.

---

## Tech Stack — Generated React App

### Core Architecture

| Decision | Technology | Rationale |
|---|---|---|
| Build tool | **Vite + React 18 (SPA)** | Lightest container footprint; no SSR overhead needed in Snowpark; sub-second HMR in dev |
| Client state | **Zustand** | Minimal boilerplate, fine-grained subscriptions, no provider nesting hell |
| Server state | **TanStack Query v5** | Handles Snowflake query lifecycle (loading, caching, refetch, pagination) declaratively |
| Charts | **Visx** | D3-primitive composability with React idioms; best performance/flexibility for data-heavy dashboards |
| Component library | **NextUI v2** | Accessible, dark-mode-ready; works in client-only Vite mode without Next.js |
| Micro-interactions | **MagicUI** | Pre-built animated components that add polish without custom animation code |
| Animations | **Framer Motion** | Layout animations, gesture interactions, and page transitions beyond what MagicUI covers |
| Code architecture | **Feature-Sliced Design (FSD)** | Enforces layer boundaries that map cleanly to Streamlit's page/widget/element hierarchy |
| Styling | **Tailwind CSS** | Utility-first; pairs naturally with NextUI's Tailwind plugin; zero runtime CSS |

### Recommended Additional Libraries

| Library | Streamlit → React Use Case | Notes |
|---|---|---|
| **TanStack Table** | `st.dataframe`, `st.table` | Sortable, filterable, paginated, column-resizable tables |
| **TanStack Virtual** | Large Snowflake result sets | Row virtualization; prevents DOM overload on 100k+ row tables |
| **React Hook Form + Zod** | All input widgets inside `st.form` | Type-safe form validation; colocates schema with component |
| **Lucide React** | Iconography across all UI | Consistent 24px icon set; tree-shakeable |
| **Sonner** | `st.success`, `st.error`, `st.warning`, `st.info`, `st.toast` | Stacked, auto-dismissing toast notifications |
| **AutoAnimate** | Layout transitions, list reorders | Single `useAutoAnimate()` hook; zero animation config |
| **nuqs** | Dashboard filter/state in URL | Makes Snowflake-filtered views shareable via URL params |
| **cmdk** | Power-user navigation | Command palette for switching pages, triggering actions |
| **React Aria (Adobe)** | All `st.form` input widget conversions | WCAG-compliant accessible primitives under React Hook Form |
| **Embla Carousel** | `st.image` galleries, media elements | Smooth, accessible image carousels |
| **React Spring** | Physics-based animations | Complements Framer Motion for spring-driven micro-animations |

---

## Repository Layout

```
STREAMLIT_REACT_COMPILER/
├── compiler/
│   ├── orchestrator/          # Pipeline entry, phase coordination, trigger.js
│   ├── skills/                # 9 category-level Claude Code skill files
│   │   ├── skill-text.md
│   │   ├── skill-data.md
│   │   ├── skill-charts.md
│   │   ├── skill-widgets.md
│   │   ├── skill-media.md
│   │   ├── skill-layout.md
│   │   ├── skill-status.md
│   │   ├── skill-state.md
│   │   └── skill-connections.md
│   ├── agents/                # Sub-agent prompt definitions
│   │   ├── analyzer.md
│   │   ├── planner.md
│   │   ├── composer.md
│   │   └── validator.md
│   ├── registry/              # registry.json — canonical element → React mapping
│   ├── templates/             # .tsx component templates, one per Streamlit element
│   └── mcp/                   # MCP server configs
│       ├── snowflake.json
│       └── filesystem.json
├── streamlit/                 # INPUT: Snowflake Streamlit .py source files
├── react-app/                 # OUTPUT: Generated Vite + React SPA
│   ├── src/
│   │   ├── app/               # FSD: providers, router, global styles
│   │   ├── pages/             # FSD: route-level page components
│   │   ├── widgets/           # FSD: composite dashboard sections
│   │   ├── features/          # FSD: interactive user features
│   │   ├── entities/          # FSD: business domain types and models
│   │   └── shared/            # FSD: ui/, api/, lib/, config/, types/
│   ├── vite.config.ts
│   ├── tsconfig.json
│   └── package.json
├── prompts/                   # Freeform prompt scratch files
├── .claude/
│   ├── settings.json          # Hook configuration
│   └── skills/                # Registered skill files
├── CLAUDE.md
└── README.md
```

---

## Compiler Architecture — The 5-Phase Agentic Pipeline

The compiler is built from four named agentic orchestration patterns, layered together. Understanding each pattern explains both what the pipeline does and why it was designed that way.

### The Four Orchestration Patterns

---

#### Pattern 1: Orchestrator-Worker

**What it is:** A single coordinator (the Orchestrator) holds the global plan and delegates to a set of specialist worker agents. Workers report results back; they do not coordinate with each other.

**Why it was selected:** Each of the 9 converter skills has heterogeneous expertise — `skill-charts` knows Visx, `skill-widgets` knows React Hook Form, `skill-state` knows Zustand. No single agent should hold all that context simultaneously. The Orchestrator is the only agent that needs a global view; workers operate with minimal, focused context windows. The alternative — peer-to-peer agents calling each other — creates circular dependency risk, coordination overhead, and opaque failure modes. In modern LLM agent systems, Orchestrator-Worker is the correct default when workers have specialized, non-overlapping domains.

**Where it appears:** The Orchestrator coordinates all 5 phases. Every agent (Analyzer, Planner, Converter × 9, Composer, Validator) is a worker.

---

#### Pattern 2: Sequential Pipeline

**What it is:** Phases execute in a fixed order, each phase consuming the artifact produced by the previous phase. No phase starts until its dependency is complete.

**Why it was selected:** Phases 1→2 and 4→5 have strict data dependencies that cannot be parallelized. The Planner cannot build a `build-plan.json` until the Analyzer has produced `conversion-manifest.json`. The Composer cannot assemble the page tree until all converter outputs exist. Forcing serial execution in these phases eliminates partial-results composition complexity and makes the pipeline deterministic and reproducible. This is the classic ETL pipeline pattern applied to agentic code generation.

**Where it appears:** Phase 1 → Phase 2 transition and Phase 4 → Phase 5 transition.

---

#### Pattern 3: Fork-Join (Fan-Out / Fan-In) — also called MapReduce

**What it is:** A single control point (the Orchestrator after Phase 2) fans out to N parallel workers, then waits for all N to complete before continuing. The join (Phase 4 Composer) reduces all parallel outputs into a single coherent result.

**Why it was selected:** Element category conversions are completely independent. Converting a `st.line_chart` has no dependency on converting a `st.slider` — they produce different files in different FSD layers. Running them serially would mean total compile time scales as O(n × T) where T is the average per-category time. Fork-Join reduces it to O(T) — the time of the slowest single converter, regardless of how many categories are present. This is also the reason agent communication must go through files (the Blackboard): shared mutable state would serialize the workers, defeating the parallelism.

**Where it appears:** Phase 3 (Convert) — up to 9 converter agents run simultaneously.

---

#### Pattern 4: Blackboard + Supervisor (with Feedback Loop)

**What it is — Blackboard:** Multiple independent agents ("knowledge sources") coordinate exclusively through a shared workspace of files rather than calling each other directly. Each agent reads from and writes to the blackboard; no agent knows what other agents are doing.

**What it is — Supervisor:** A controller (Orchestrator) monitors worker output quality. When a worker fails, the Supervisor identifies which specific worker is responsible and re-dispatches only that worker, without restarting the entire pipeline.

**Why the Blackboard was selected:** Originating from the HEARSAY-II speech recognition system (1970s), the Blackboard pattern solves exactly the coordination problem this compiler faces: many heterogeneous specialists that must collaborate without coupling. Making files (`conversion-manifest.json`, `build-plan.json`, `.tsx` outputs) the sole communication channel means: (a) any agent can be re-run in isolation for debugging without side effects on others, (b) the full intermediate state is inspectable at any point with no special tooling, (c) Phase 3 parallelism is inherently safe because writers target different output paths. The alternative — agents invoking each other via API calls or message passing — introduces hidden state, ordering dependencies, and opaque failure chains.

**Why the Supervisor feedback loop was selected:** TypeScript compilation errors from the Validator are deterministic and localized — they reference specific files and line numbers, which trace back to a specific converter agent. Rather than failing the entire compilation, the Supervisor pattern lets the Orchestrator re-dispatch only the offending converter with the error context attached. This makes error recovery O(1) in the number of broken agents, not O(n) in total pipeline cost.

**Where it appears:** Blackboard — all phases use file-based communication. Supervisor — Phase 5 (Validator) reports errors back to the Orchestrator for targeted re-conversion.

---

### Pipeline Diagram

```
[Trigger: .py file written to streamlit/]         ← Filesystem MCP + PostToolUse hook
              │
              ▼
     ┌──────────────────────┐
     │      Orchestrator     │  [ORCHESTRATOR-WORKER]
     │  Reads streamlit/*.py │  Holds global plan; delegates to all worker agents
     │  Loads registry.json  │  Never executes conversion logic itself
     └────────┬─────────────┘
              │
    ┌─────────▼───────────────┐
    │   Phase 1: Analyze       │  [SEQUENTIAL PIPELINE — serial]
    │   Analyzer Agent (Worker)│  AST-parses Python; inventories all st.* calls;
    │                          │  extracts data bindings and session_state keys
    └─────────┬────────────────┘
              │ writes → conversion-manifest.json       [BLACKBOARD]
    ┌─────────▼───────────────┐
    │   Phase 2: Plan          │  [SEQUENTIAL PIPELINE — serial]
    │   Planner Agent (Worker) │  Reads manifest; maps each element to skill,
    │                          │  template, FSD layer, Zustand/TanStack wiring
    └─────────┬────────────────┘
              │ writes → build-plan.json                [BLACKBOARD]
              │
    ┌─────────▼──────────────────────────────────────────┐
    │   Phase 3: Convert                                  │  [FORK-JOIN — parallel]
    │   One worker per category present in build-plan     │
    │                                                     │
    │   ┌────────────┐  ┌─────────────┐  ┌────────────┐  │
    │   │ skill-text │  │ skill-charts│  │ skill-data │  │
    │   └────────────┘  └─────────────┘  └────────────┘  │
    │   ┌──────────────┐ ┌────────────┐  ┌────────────┐  │
    │   │skill-widgets │ │skill-layout│  │skill-state │  │
    │   └──────────────┘ └────────────┘  └────────────┘  │
    │             ... (up to 9 parallel agents)           │
    └─────────┬──────────────────────────────────────────┘
              │ each writes → react-app/src/{fsd-layer}/*.tsx   [BLACKBOARD]
    ┌─────────▼───────────────┐
    │   Phase 4: Compose       │  [FORK-JOIN join / SEQUENTIAL PIPELINE — serial]
    │   Composer Agent (Worker)│  Reads all converter outputs; assembles page
    │                          │  component tree; wires Zustand + TanStack Query
    │                          │  providers; writes app/ and pages/ layers
    └─────────┬────────────────┘
              │
    ┌─────────▼───────────────┐
    │   Phase 5: Validate      │  [SUPERVISOR feedback loop]
    │   Validator Agent (Worker)│ Runs tsc --noEmit on react-app/src/;
    │                          │  on error: reports offending file + agent
    │                          │  back to Orchestrator for targeted re-run
    └─────────────────────────┘
              │ on error ──────────────────────────────────────┐
              │                                                 ▼
              │                                    Orchestrator re-dispatches
              │                                    only the failing converter
              │                                    agent with error context
              └─── on success → compilation complete
```

### Why File-Coupled Stateless Agents (the Blackboard in Practice)

Every agent in this pipeline is stateless: it reads its inputs from files, writes its outputs to files, and exits. Agents never hold in-memory state between phases and never call each other. Three concrete consequences:

- **Phase 3 parallelism is inherently safe** — converter agents write to different output paths; no locking needed
- **Any agent is independently re-runnable** — drop a new `build-plan.json` and re-run only `skill-charts` without touching any other phase
- **Full intermediate state is always inspectable** — `conversion-manifest.json` and `build-plan.json` are human-readable files at every point in the pipeline

---

## Skill Granularity Design

### Why Category-Level (Not Per-Element) Skills

Streamlit has 100+ individual API elements. Per-element skills would create 100+ files with massive prompt duplication and fragmented context. All input widgets share the same React controlled-component pattern — the only variation is the specific NextUI/React Aria primitive used. Encoding that variation in `registry.json` (data) rather than separate skill prompts (code) is more maintainable and keeps each agent's context window lean.

The **registry pattern**: `compiler/registry/registry.json` holds the element-to-template mapping. Adding support for a new Streamlit element is a JSON entry + template file, not a new skill.

### Chart Skills Are the Exception — More Granular by Design

For non-chart elements, one skill per category is the right call. Charts are different. The Visx primitives for a line chart (`LineSeries` inside `XYChart`) are architecturally unrelated to the primitives for a pie chart (`Pie`, `Arc` from `@visx/shape`) or a geographic map (`react-map-gl`, `deck.gl`). A single `skill-charts` agent holding all of that context simultaneously would produce lower-quality conversions and larger, less-focused prompts.

The deciding axis is **which Visx (or mapping) primitive family the target uses**:

| Chart Skill | Visx / Library Target | Grouping Rationale |
|---|---|---|
| `skill-charts-xy` | `XYChart` + `LineSeries` / `AreaSeries` | Line and area are near-identical: same continuous axes, same data shape, same tooltip/legend pattern — differ only in `<LineSeries>` vs `<AreaSeries>` |
| `skill-charts-bar` | `XYChart` + `BarSeries` / `BarGroup` / `BarStack` | Shares `XYChart` infrastructure but requires `scaleBand` (categorical x-axis), grouped/stacked variants, and horizontal orientation logic |
| `skill-charts-scatter` | `XYChart` + `GlyphSeries` | Both axes continuous like line/area but entirely different visual encoding and interaction (point sizing, shape, jitter) |
| `skill-charts-radial` | `@visx/shape` `Pie`, `Arc` | No axes, polar coordinates, arc sweep math — zero overlap with XYChart skills |
| `skill-charts-geo` | `react-map-gl` (MapLibre) + `deck.gl` | Completely different library stack; coordinate systems, tile rendering, and layer composition are unrelated to Visx |
| `skill-charts-network` | `react-flow` / `@visx/network` | DAG/graph layout algorithms, node-edge data model, and drag-to-reposition interactions have no overlap with chart primitives |
| `skill-charts-spec` | Parser → routes to above skills | `altair_chart`, `vega_lite_chart`, `plotly_chart`, `pyplot` are not a chart type — they are specs/code that must be parsed to detect the underlying chart type, then routed to the appropriate skill above |

`skill-charts-spec` is the **router skill**: it reads the Vega-Lite JSON, Plotly figure dict, or matplotlib code and produces a normalized `ChartIntent` object (type + data binding + encodings). The Orchestrator then dispatches to `skill-charts-xy`, `skill-charts-bar`, etc. accordingly.

### Complete Skill Roster (16 Skills)

**9 non-chart skills + 7 chart skills = 16 total**

| # | Skill | Elements Covered (count) | Primary React / Library Target |
|---|---|---|---|
| 1 | `skill-text` | write, write_stream (text), markdown, title, header, subheader, badge, caption, code, echo, latex, text, divider, help, html (15) | ReactMarkdown, react-syntax-highlighter, KaTeX, NextUI typography |
| 2 | `skill-data` | dataframe, data_editor, column_config, table, metric, json (6) | TanStack Table + TanStack Virtual, react-json-view |
| 3 | `skill-widgets` | button, download_button, form_submit_button, link_button, menu_button, checkbox, color_picker, feedback, multiselect, pills, radio, segmented_control, selectbox, select_slider, toggle, number_input, slider, date_input, datetime_input, time_input, text_area, text_input, audio_input, file_uploader, camera_input, form (26) | React Hook Form + Zod + React Aria + NextUI |
| 4 | `skill-media` | image, logo, pdf, audio, video, iframe (6) | `<img>`, `<audio>`, `<video>`, react-pdf, Embla Carousel |
| 5 | `skill-layout` | columns, container, dialog, empty, expander, popover, sidebar, space, tabs, navigation, Page, page_link, switch_page (13) | NextUI layout primitives, TanStack Router |
| 6 | `skill-chat` | chat_input, chat_message, status, write_stream (streaming) (4) | Role-based message bubbles, EventSource / ReadableStream, React Suspense |
| 7 | `skill-status` | progress, spinner, toast, balloons, snow, success, info, warning, error, exception (10) | Sonner, NextUI Progress/Spinner, Framer Motion particles |
| 8 | `skill-state` | session_state, cache_data, cache_resource, query_params, context, fragment, rerun, stop (8) | Zustand, TanStack Query, nuqs |
| 9 | `skill-connections` | connection, SnowflakeConnection, SQLConnection, BaseConnection, secrets, login, logout, user (8) | TanStack Query hooks, Snowflake MCP schema introspection, env vars |
| 10 | `skill-charts-xy` | line_chart, area_chart (2) | Visx XYChart + LineSeries / AreaSeries |
| 11 | `skill-charts-bar` | bar_chart (1) | Visx XYChart + BarSeries / BarGroup / BarStack |
| 12 | `skill-charts-scatter` | scatter_chart (1) | Visx XYChart + GlyphSeries |
| 13 | `skill-charts-radial` | *(routed from skill-charts-spec when pie/donut/sunburst detected)* | Visx `@visx/shape` Pie, Arc |
| 14 | `skill-charts-geo` | map, pydeck_chart (2) | react-map-gl (MapLibre), deck.gl |
| 15 | `skill-charts-network` | graphviz_chart (1) | react-flow, `@visx/network` |
| 16 | `skill-charts-spec` | altair_chart, vega_lite_chart, plotly_chart, pyplot (4) | Parser → ChartIntent → routes to skills 10–15 |
| 17 | `skill-data-model` | Runs pre-compilation on all `st.connection` SQL queries | Snowflake MCP schema introspection → LCAG computation → star schema validation → `data-model-assessment.json` |

**9 non-chart skills + 7 chart skills + 1 data model assessment skill = 17 total**

`skill-data-model` runs as Phase 0 (before the Analyzer) or is triggered manually. It is the only skill that can halt compilation — a `fail` feasibility score on any page requires the data model to be resolved before the pipeline proceeds.

---

## Complete Streamlit → Skill Mapping

Every Streamlit API element mapped to its compiler skill, React target, and conversion notes. Elements marked **[compiler-only]** produce metadata or configuration used by the pipeline itself, not a React component.

### Write & Magic

| Element | Skill | React / Library Target | Notes |
|---|---|---|---|
| `st.write` | `skill-text` | Polymorphic renderer | Dispatches to markdown, table, chart, or JSON renderer based on argument type at analysis time |
| `st.write_stream` | `skill-chat` | EventSource / ReadableStream + React Suspense | Streaming token output; maps to chat message bubble with live append |

### Text Elements

| Element | Skill | React / Library Target | Notes |
|---|---|---|---|
| `st.title` | `skill-text` | `<h1>` + NextUI Heading | Page-level heading |
| `st.header` | `skill-text` | `<h2>` + NextUI Heading | Section heading |
| `st.subheader` | `skill-text` | `<h3>` + NextUI Heading | Subsection heading |
| `st.markdown` | `skill-text` | ReactMarkdown + remark-gfm | Supports tables, task lists, inline code |
| `st.badge` | `skill-text` | NextUI Chip | Colored pill/tag label |
| `st.caption` | `skill-text` | `<p className="text-sm text-default-400">` | Muted helper text |
| `st.code` | `skill-text` | react-syntax-highlighter (Prism) | Language-aware code block with copy button |
| `st.echo` | `skill-text` | react-syntax-highlighter + rendered output | Displays source code then renders the result below it |
| `st.latex` | `skill-text` | react-katex | KaTeX math rendering inline or block |
| `st.text` | `skill-text` | `<pre className="font-mono">` | Fixed-width monospace text |
| `st.divider` | `skill-text` | NextUI Divider | `<hr>` with optional label |
| `st.help` | `skill-text` | NextUI Tooltip / Popover | Shows docstring; surfaces as hover tooltip on a `?` icon |
| `st.html` | `skill-text` | `dangerouslySetInnerHTML` (sandboxed iframe) | Raw HTML passthrough; wrapped in isolated iframe for safety |
| `st.iframe` | `skill-media` | `<iframe>` | Direct iframe embed |

### Data Elements

| Element | Skill | React / Library Target | Notes |
|---|---|---|---|
| `st.dataframe` | `skill-data` | TanStack Table + TanStack Virtual | Read-only; row virtualization for large Snowflake result sets; column sorting/filtering |
| `st.data_editor` | `skill-data` | TanStack Table (editable cells) | Cell editing via controlled state; row add/delete; maps edited rows back to Zustand or TanStack mutation |
| `st.column_config` | `skill-data` | TanStack column def options | **[compiler-only at element level]** — read by skill-data to configure column types, formatting, editability |
| `st.table` | `skill-data` | TanStack Table (static) | No sorting, no pagination, no virtualization; for small static tables only |
| `st.metric` | `skill-data` | Custom KPI card | Number + delta indicator + label; Framer Motion count-up animation on mount |
| `st.json` | `skill-data` | react-json-view | Collapsible JSON tree with syntax highlighting |

### Chart Elements

| Element | Skill | React / Library Target | Notes |
|---|---|---|---|
| `st.line_chart` | `skill-charts-xy` | Visx XYChart + LineSeries | Continuous x-axis (scaleTime or scaleLinear); multi-series by color param; Snowflake MCP informs scale type |
| `st.area_chart` | `skill-charts-xy` | Visx XYChart + AreaSeries | Near-identical to line_chart; same skill, different series component and optional gradient fill |
| `st.bar_chart` | `skill-charts-bar` | Visx XYChart + BarSeries / BarGroup / BarStack | Categorical x-axis (scaleBand); horizontal=True flips axes; multi-series becomes BarGroup or BarStack |
| `st.scatter_chart` | `skill-charts-scatter` | Visx XYChart + GlyphSeries | Both axes continuous; supports size encoding via third column; point shape configurable |
| `st.map` | `skill-charts-geo` | react-map-gl (MapLibre GL) | Lat/lon point scatter map; uses free MapLibre tiles by default |
| `st.pydeck_chart` | `skill-charts-geo` | deck.gl + react-map-gl | Advanced layer types (HexagonLayer, ScatterplotLayer, ArcLayer, etc.); parses PyDeck layer config |
| `st.altair_chart` | `skill-charts-spec` | Parser → ChartIntent → routed skill | Parses Vega-Lite JSON spec; extracts mark type + encodings → routes to xy/bar/scatter/radial |
| `st.vega_lite_chart` | `skill-charts-spec` | Parser → ChartIntent → routed skill | Same Vega-Lite spec format as altair_chart; identical conversion path |
| `st.plotly_chart` | `skill-charts-spec` | Parser → ChartIntent → routed skill | Parses Plotly figure dict; `type` field (scatter, bar, pie, etc.) determines routing |
| `st.pyplot` | `skill-charts-spec` | Parser → ChartIntent → routed skill | Analyzes matplotlib code AST; infers chart type from `plot()`, `bar()`, `scatter()`, `pie()` calls |
| `st.graphviz_chart` | `skill-charts-network` | react-flow | Parses DOT language graph definition; maps nodes/edges to react-flow node/edge objects |

**Radial chart note:** `skill-charts-radial` (Visx `Pie` / `Arc`) has no direct Streamlit native element. It is the **routing target** when `skill-charts-spec` detects a pie, donut, or sunburst chart type inside an altair/plotly/vega_lite spec.

### Input Widgets

| Element | Skill | React / Library Target | Notes |
|---|---|---|---|
| `st.button` | `skill-widgets` | NextUI Button | onClick handler; disabled state; variant mapping (primary/secondary/ghost) |
| `st.link_button` | `skill-widgets` | NextUI Button as `<a>` / TanStack Router Link | External URL opens new tab; internal path uses router |
| `st.download_button` | `skill-widgets` | NextUI Button + Blob download | Creates object URL from data; triggers browser download on click |
| `st.form_submit_button` | `skill-widgets` | React Hook Form `<Button type="submit">` | Must be child of `st.form` wrapper (see Execution Flow) |
| `st.menu_button` | `skill-widgets` | NextUI Dropdown + Button trigger | Popover menu with nested options |
| `st.checkbox` | `skill-widgets` | NextUI Checkbox + React Hook Form | Controlled boolean; Zod `z.boolean()` schema |
| `st.toggle` | `skill-widgets` | NextUI Switch + React Hook Form | Functionally identical to checkbox; different visual affordance |
| `st.radio` | `skill-widgets` | NextUI RadioGroup + React Hook Form | Single-select from list of options; React Aria for a11y |
| `st.selectbox` | `skill-widgets` | NextUI Select (single) + React Hook Form | Dropdown single-select; searchable via filter prop |
| `st.multiselect` | `skill-widgets` | NextUI Select (multiple) + React Hook Form | Chip-based multi-select; default values preserved |
| `st.pills` | `skill-widgets` | NextUI ButtonGroup (toggle) | Toggle-style multi-select as pill buttons; newer Streamlit element |
| `st.segmented_control` | `skill-widgets` | NextUI Tabs (as control) or ButtonGroup | Single-select as connected button group; maps to tab-style switcher |
| `st.feedback` | `skill-widgets` | Custom star/thumbs rating component | Thumbs up/down or 1–5 star rating; controlled via React Hook Form |
| `st.slider` | `skill-widgets` | NextUI Slider + React Hook Form | Single value or range (tuple); step, min, max preserved |
| `st.select_slider` | `skill-widgets` | NextUI Slider (discrete steps) + React Hook Form | Categorical values on slider track; maps options array to numeric indices |
| `st.text_input` | `skill-widgets` | NextUI Input + React Hook Form + Zod | Type inference from Streamlit type param; Zod string schema |
| `st.number_input` | `skill-widgets` | NextUI Input[type=number] + React Hook Form + Zod | `z.number().min().max().step()` from Streamlit params |
| `st.text_area` | `skill-widgets` | NextUI Textarea + React Hook Form | Auto-resize; max_chars → maxLength |
| `st.date_input` | `skill-widgets` | React Aria DatePicker + React Hook Form | Single date or date range; locale-aware formatting |
| `st.datetime_input` | `skill-widgets` | React Aria DatePicker + TimeField + React Hook Form | Combined date + time; newer Streamlit element |
| `st.time_input` | `skill-widgets` | React Aria TimeField + React Hook Form | HH:MM with step; React Aria handles keyboard navigation |
| `st.color_picker` | `skill-widgets` | react-colorful + NextUI Popover + React Hook Form | Hex color output; popover trigger with swatch preview |
| `st.file_uploader` | `skill-widgets` | React Dropzone + React Hook Form | Single or multiple files; type filtering; drag-and-drop zone |
| `st.audio_input` | `skill-widgets` | MediaDevices API + Web Audio + React Hook Form | Microphone recording; waveform preview; newer Streamlit element |
| `st.camera_input` | `skill-widgets` | MediaDevices API `getUserMedia` + React Hook Form | Live camera preview; capture to File object |
| `st.chat_input` | `skill-chat` | Controlled input + send button | Listed under widgets in Streamlit API but belongs to chat context; see Chat Elements |

### Media Elements

| Element | Skill | React / Library Target | Notes |
|---|---|---|---|
| `st.image` | `skill-media` | `<img>` with lazy loading | Single image or list (Embla Carousel); caption support; use_container_width → 100% |
| `st.logo` | `skill-media` | `<img>` in app header slot | Wired into the layout header; link prop → wraps in `<a>` |
| `st.audio` | `skill-media` | `<audio controls>` | Autoplay, loop, format support |
| `st.video` | `skill-media` | `<video controls>` / react-player | Local file or URL; react-player for YouTube/Vimeo URLs |
| `st.pdf` | `skill-media` | react-pdf | Paginated PDF viewer; newer Streamlit element |
| `st.iframe` | `skill-media` | `<iframe sandbox>` | Height/width preserved; sandbox attribute for security |

### Layouts & Containers

| Element | Skill | React / Library Target | Notes |
|---|---|---|---|
| `st.columns` | `skill-layout` | CSS Grid / Tailwind `grid grid-cols-N` | Proportional widths mapped to `grid-cols` fractions; gap preserved |
| `st.tabs` | `skill-layout` | NextUI Tabs | Tab labels + content panels; URL sync via nuqs optional |
| `st.expander` | `skill-layout` | NextUI Accordion | expanded default state preserved; AutoAnimate for open/close |
| `st.sidebar` | `skill-layout` | Fixed sidebar + Zustand open/close state | Responsive: collapses to drawer on mobile; width configurable |
| `st.container` | `skill-layout` | `<div>` with optional NextUI Card | border=True → Card wrapper; height → max-height with scroll |
| `st.empty` | `skill-layout` | `<div>` + conditional render | State-driven content swap; maps to conditional React render |
| `st.popover` | `skill-layout` | NextUI Popover | Trigger + content; placement prop preserved |
| `st.dialog` | `skill-layout` | NextUI Modal | title, width preserved; also listed under Execution Flow |
| `st.space` | `skill-layout` | `<div className="h-N">` | Explicit vertical spacer; maps to Tailwind height class |

### Navigation & Pages

| Element | Skill | React / Library Target | Notes |
|---|---|---|---|
| `st.navigation` | `skill-layout` | TanStack Router route tree | Converts multi-page app to router config; each `st.Page` becomes a route |
| `st.Page` | `skill-layout` | TanStack Router route definition | title → document title; icon → nav icon; url_path → route path |
| `st.page_link` | `skill-layout` | TanStack Router `<Link>` | Internal navigation; label + icon preserved |
| `st.switch_page` | `skill-layout` | TanStack Router `useNavigate()` | Programmatic navigation; compiles to `navigate("/path")` call |

### Chat Elements

| Element | Skill | React / Library Target | Notes |
|---|---|---|---|
| `st.chat_message` | `skill-chat` | Role-based message bubble component | `role` → avatar + alignment (user=right, assistant=left); custom avatars supported |
| `st.chat_input` | `skill-chat` | Controlled `<textarea>` + send button | Enter-to-submit; disabled state during streaming; Shift+Enter for newline |
| `st.status` | `skill-chat` | Collapsible status card with spinner | Streaming operation status; expand on complete; maps to custom accordion component |
| `st.write_stream` | `skill-chat` | EventSource / ReadableStream renderer | Token-by-token append inside a chat bubble; Framer Motion text reveal |

### Status Elements

| Element | Skill | React / Library Target | Notes |
|---|---|---|---|
| `st.progress` | `skill-status` | NextUI Progress | value 0–100; label optional; animated fill |
| `st.spinner` | `skill-status` | NextUI Spinner | Wraps children; shows spinner while condition is true |
| `st.toast` | `skill-status` | Sonner `toast()` | Positioned; auto-dismiss; action button optional |
| `st.success` | `skill-status` | Sonner `toast.success()` or NextUI Alert | Context-dependent: transient → Sonner; persistent → Alert card |
| `st.info` | `skill-status` | Sonner `toast.info()` or NextUI Alert | Same context rule as success |
| `st.warning` | `skill-status` | Sonner `toast.warning()` or NextUI Alert | Same context rule as success |
| `st.error` | `skill-status` | Sonner `toast.error()` or NextUI Alert | Same context rule as success |
| `st.exception` | `skill-status` | Custom error card + React Error Boundary | Stack trace formatted in code block; collapsible |
| `st.balloons` | `skill-status` | Framer Motion confetti particles | Celebratory animation; fires once then cleans up |
| `st.snow` | `skill-status` | Framer Motion particle animation | Falling snow particles; same pattern as balloons |

### Authentication & User Info

| Element | Skill | React / Library Target | Notes |
|---|---|---|---|
| `st.login` | `skill-connections` | Snowflake OAuth redirect handler | Initiates Snowflake OAuth PKCE flow; stores token in Zustand auth slice |
| `st.logout` | `skill-connections` | Clear auth state + redirect | Clears Zustand auth slice; invalidates TanStack Query cache |
| `st.user` | `skill-connections` | Zustand auth selector | Reads current user from Snowflake session context stored in auth slice |

### Execution Flow

| Element | Skill | React / Library Target | Notes |
|---|---|---|---|
| `st.form` | `skill-widgets` | React Hook Form `<FormProvider>` | Wraps all child input widgets; submit fires validation then mutation |
| `st.form_submit_button` | `skill-widgets` | `<Button type="submit">` | Must be inside a `st.form` → `<FormProvider>` wrapper |
| `st.dialog` | `skill-layout` | NextUI Modal | Also listed under Layouts; same conversion |
| `st.fragment` | `skill-state` | React component boundary | Extracts into independent component; `run_every` → TanStack Query `refetchInterval` |
| `st.rerun` | `skill-state` | `queryClient.invalidateQueries()` | Triggers re-fetch of relevant TanStack Query data; Zustand state reset if needed |
| `st.stop` | `skill-state` | Early return / conditional render | `if (!condition) return null;` in the React component |

### Caching & State

| Element | Skill | React / Library Target | Notes |
|---|---|---|---|
| `st.session_state` | `skill-state` | Zustand store slice | Each session_state key → named Zustand slice; persist middleware for cross-reload persistence |
| `st.cache_data` | `skill-state` | TanStack Query (`queryKey` + `queryFn` + `staleTime`) | TTL → `staleTime`; cache key derived from function name + args |
| `st.cache_resource` | `skill-state` | Module-level singleton or Zustand non-serializable store | For singleton resources (DB connections, ML models); not serialized |
| `st.query_params` | `skill-state` | nuqs `useQueryState` | URL search param sync; shareable filtered dashboard states |
| `st.context` | `skill-state` | React Context or Zustand | Compiler metadata (theme, user, page) exposed as context values |

### Connections & Secrets

| Element | Skill | React / Library Target | Notes |
|---|---|---|---|
| `st.connection` | `skill-connections` | TanStack Query hook + typed API client | Snowflake MCP reads the target schema; generates typed `useSnowflakeQuery` hook in `shared/api/` |
| `st.connections.SnowflakeConnection` | `skill-connections` | Snowflake REST API client (typed) | SQL → typed fetch function; column types from Snowflake MCP |
| `st.connections.SQLConnection` | `skill-connections` | Generic SQL API client | Non-Snowflake SQL; typed via schema inspection |
| `st.connections.BaseConnection` | `skill-connections` | Custom API client scaffold | Base class conversion; generates abstract fetch wrapper |
| `st.secrets` | `skill-connections` | `import.meta.env.VITE_*` | Secrets → Vite env vars; `.env.example` generated alongside |

### Configuration (Compiler-Level — No React Component Output)

| Element | Compiler Action | Notes |
|---|---|---|
| `st.set_page_config` | Sets `document.title`, favicon link tag, layout class, initial sidebar state | `page_title` → `<title>`; `layout="wide"` → full-width CSS class; `page_icon` → favicon |
| `st.get_option` | Read-only compiler metadata | No React output; used to inform compilation decisions |
| `st.set_option` | Compiler metadata | No React output |

### Custom Components (Passthrough)

| Element | Skill | React / Library Target | Notes |
|---|---|---|---|
| `st.components.v1.html` | `skill-text` | `dangerouslySetInnerHTML` | Raw HTML block; same as `st.html` |
| `st.components.v1.iframe` | `skill-media` | `<iframe sandbox>` | Same as `st.iframe` |
| `st.components.v1.declare_component` | Manual review required | Custom web component | Streamlit custom components are already web-based; extracted and wired as React components with prop mapping |
| `st.components.v2.component` | Manual review required | Custom React component | Native React component; imported directly into the compiled app |

---

## Mapper — Registry Architecture & Agent Indexing

The mapping table above is **human-readable documentation only**. It is not what agents load or search at runtime. The actual mapper is `compiler/registry/`, a set of machine-readable JSON files with the same data structured for O(1) lookup. This section documents how the registry is structured, how agents index into it, and how context is kept minimal through each pipeline phase.

---

### The Core Principle: Progressive Narrowing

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

By the time a converter agent runs in Phase 3, its context injection is exactly three things:

1. Its skill prompt file (e.g., `skill-charts-xy.md`) — conversion instructions
2. Its build-plan section — only the elements from this app that belong to its skill
3. The template files for those specific elements

No agent reads the README. No agent loads the full 100-element registry. The Orchestrator never passes irrelevant sections to a worker.

---

### Registry File Structure

```
compiler/registry/
├── by-element.json          # Primary index — keyed by element name, O(1) lookup
├── by-skill/                # Pre-sliced per-skill indexes — injected directly into agent context
│   ├── skill-text.json
│   ├── skill-data.json
│   ├── skill-charts-xy.json
│   ├── skill-charts-bar.json
│   ├── skill-charts-scatter.json
│   ├── skill-charts-radial.json
│   ├── skill-charts-geo.json
│   ├── skill-charts-network.json
│   ├── skill-charts-spec.json
│   ├── skill-widgets.json
│   ├── skill-media.json
│   ├── skill-layout.json
│   ├── skill-chat.json
│   ├── skill-status.json
│   ├── skill-state.json
│   └── skill-connections.json
└── templates/               # .tsx component templates, one per element
    ├── charts/
    │   ├── LineChart.tsx
    │   ├── AreaChart.tsx
    │   ├── BarChart.tsx
    │   └── ...
    ├── widgets/
    │   ├── TextInput.tsx
    │   ├── SelectBox.tsx
    │   └── ...
    └── ...
```

**`by-element.json` is the source of truth.** The `by-skill/` files and the README mapping table are both derived from it. Adding a new Streamlit element means one entry in `by-element.json` plus one template file — the `by-skill/` slice and the README table are regenerated automatically by a compiler script.

---

### `by-element.json` — Primary Index Schema

Keyed by element name. Used by the Analyzer (Phase 1) to enrich detected elements and by the Planner (Phase 2) to build the grouped build plan.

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
  },
  "st.text_input": {
    "skill": "skill-widgets",
    "fsdLayer": "features",
    "template": "templates/widgets/TextInput.tsx",
    "reactTarget": "NextUI Input + React Hook Form + Zod",
    "category": "widget",
    "tags": ["form", "controlled", "zod-string"]
  },
  "st.dataframe": {
    "skill": "skill-data",
    "fsdLayer": "widgets",
    "template": "templates/data/Dataframe.tsx",
    "reactTarget": "TanStack Table + TanStack Virtual",
    "category": "data",
    "tags": ["table", "virtual-scroll", "sortable", "filterable"]
  }
}
```

**Field reference:**

| Field | Type | Purpose |
|---|---|---|
| `skill` | string | Which skill handles this element; Orchestrator uses this to decide which agents to spawn |
| `fsdLayer` | string | FSD destination layer (`app`, `pages`, `widgets`, `features`, `entities`, `shared`) |
| `template` | string \| null | Path to the `.tsx` template; `null` for spec/router elements that route to a child skill |
| `reactTarget` | string | Human-readable React/library target (also used in generated PR descriptions) |
| `category` | string | Streamlit API category for grouping and logging |
| `tags` | string[] | Semantic tags used by skill agents to select the right template variant (e.g., `"grouped"` vs `"stacked"` for bar charts) |

---

### `by-skill/*.json` — Per-Skill Slices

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

### `conversion-manifest.json` — Phase 1 Output

The Analyzer reads `streamlit/*.py`, detects every `st.*` call, looks up each in `by-element.json`, and writes the enriched manifest. This is the first narrowing step — only elements actually present in the source app appear here.

```json
{
  "source": "streamlit/sales_dashboard.py",
  "analyzed_at": "2026-05-18T00:00:00Z",
  "elements": [
    {
      "element": "st.line_chart",
      "skill": "skill-charts-xy",
      "fsdLayer": "widgets",
      "template": "templates/charts/LineChart.tsx",
      "props": { "x": "col1", "y": "col2", "color": "col3" },
      "dataSource": {
        "type": "inline_dataframe",
        "variable": "df",
        "columns": ["col1", "col2", "col3"]
      },
      "location": { "line": 14, "context": "main body" }
    },
    {
      "element": "st.selectbox",
      "skill": "skill-widgets",
      "fsdLayer": "features",
      "template": "templates/widgets/SelectBox.tsx",
      "props": { "label": "Region", "options": ["US", "EU", "APAC"], "key": "region" },
      "dataSource": { "type": "inline_literal" },
      "location": { "line": 8, "context": "sidebar" }
    }
  ]
}
```

---

### `build-plan.json` — Phase 2 Output

The Planner reads the manifest and produces the build plan — the same elements regrouped by skill. This is what the Orchestrator reads to know exactly which agents to spawn (`skills_required`), and what each agent receives as its work order.

```json
{
  "source": "streamlit/sales_dashboard.py",
  "planned_at": "2026-05-18T00:00:00Z",
  "skills_required": ["skill-charts-xy", "skill-widgets", "skill-state"],
  "by_skill": {
    "skill-charts-xy": {
      "skill_file": "compiler/skills/skill-charts-xy.md",
      "registry_slice": "compiler/registry/by-skill/skill-charts-xy.json",
      "elements": [
        {
          "element": "st.line_chart",
          "template": "templates/charts/LineChart.tsx",
          "props": { "x": "col1", "y": "col2", "color": "col3" },
          "dataSource": { "type": "inline_dataframe", "variable": "df" },
          "outputPath": "react-app/src/widgets/SalesLineChart/",
          "componentName": "SalesLineChart"
        }
      ]
    },
    "skill-widgets": {
      "skill_file": "compiler/skills/skill-widgets.md",
      "registry_slice": "compiler/registry/by-skill/skill-widgets.json",
      "elements": [
        {
          "element": "st.selectbox",
          "template": "templates/widgets/SelectBox.tsx",
          "props": { "label": "Region", "options": ["US", "EU", "APAC"], "key": "region" },
          "outputPath": "react-app/src/features/RegionSelector/",
          "componentName": "RegionSelector",
          "zustandSlice": "dashboardStore.region"
        }
      ]
    },
    "skill-state": {
      "skill_file": "compiler/skills/skill-state.md",
      "registry_slice": "compiler/registry/by-skill/skill-state.json",
      "elements": [
        {
          "element": "st.session_state",
          "keys": ["region"],
          "outputPath": "react-app/src/shared/lib/stores/dashboardStore.ts",
          "storeShape": { "region": "string" }
        }
      ]
    }
  }
}
```

The `skills_required` array is all the Orchestrator needs to spawn the right Phase 3 agents. Each agent then receives only its `by_skill["skill-name"]` section — not the full build plan.

---

### What Each Agent Receives (Context Injection Summary)

| Agent | Files Loaded | Why Only These |
|---|---|---|
| **Analyzer** | `streamlit/*.py` + `registry/by-element.json` | Needs the full registry to enrich any possible element; this is the only agent that touches the full index |
| **Planner** | `conversion-manifest.json` + `registry/by-element.json` (for template resolution) | Reads manifest to group; re-checks registry for template paths and FSD layer validation |
| **Converter (e.g., skill-charts-xy)** | `compiler/skills/skill-charts-xy.md` + `registry/by-skill/skill-charts-xy.json` + its `build-plan.json` section | Receives only the 2-element slice; zero knowledge of other skills or other elements in the app |
| **Composer** | All converter output `.tsx` files + `build-plan.json` | Needs to assemble the full page tree; reads outputs not the registry |
| **Validator** | Generated `react-app/src/**/*.tsx` | Runs `tsc --noEmit`; reports file + line; no registry access needed |

---

### Keeping the README Table and Registry in Sync

The mapping table in the **Complete Streamlit → Skill Mapping** section above is generated from `by-element.json` by a compiler script (`compiler/orchestrator/generate-docs.js`). It is never edited manually.

```
registry/by-element.json   ← source of truth (edit this)
        ↓  generate-docs.js
README.md mapping table    ← generated, do not edit directly
        ↓  also generates
registry/by-skill/*.json   ← generated, do not edit directly
```

When adding a new Streamlit element: edit `by-element.json`, add a template file under `compiler/registry/templates/`, then run `generate-docs.js` to sync the README and the per-skill slice files.

---

## Claude Code Architecture — How the Compiler Is Grounded

### Is the Registry Pattern Standard in Claude?

The registry itself is not a Claude built-in — it is a **custom prompt engineering data layer** designed specifically to operate within Claude's constraints. What IS standard in Claude Code are the underlying primitives the registry feeds into: the `Agent` tool, the skill system, `PostToolUse` hooks, MCP servers, and `CLAUDE.md` context injection.

The orchestration *patterns* used in this compiler (Orchestrator-Worker, Blackboard via file-based Read/Write, context injection via agent prompts, Fork-Join via parallel Agent spawning) are standard Claude multi-agent patterns documented in Anthropic's agent SDK. The registry is how we implement those patterns at the scale of 100+ elements without exhausting any agent's context window.

Put another way:

| Layer | What It Is | Standard Claude? |
|---|---|---|
| `Agent` tool spawning | Orchestrator spawns worker agents with focused prompts | Yes — native Claude Code primitive |
| `PostToolUse` hooks | File write on `streamlit/*.py` triggers the pipeline | Yes — native Claude Code feature |
| Skill files (`.md`) | Registered in `.claude/skills/`; invoked to inject expert context | Yes — native Claude Code feature |
| `CLAUDE.md` | Always-loaded project context for every Claude session | Yes — native Claude Code feature |
| MCP servers | Snowflake and Filesystem MCPs extend Claude's tool access | Yes — standard MCP protocol |
| `by-element.json` registry | Machine-readable element→skill lookup table | No — custom data layer |
| `build-plan.json` | Per-run pipeline artifact, grouped by skill | No — custom pipeline artifact |
| Progressive narrowing | Registry → manifest → plan → skill slice injected into agent | No — custom architecture pattern |
| `generate-docs.js` | Keeps registry, README table, and by-skill slices in sync | No — custom tooling |

---

### Claude Code's Native Primitives — and How Each Powers the Pipeline

#### 1. `CLAUDE.md` — Always-On Project Context

Every Claude Code session in this repository automatically loads `CLAUDE.md` before any task begins. This means:
- The skill catalog (all 16 skills and their element coverage) is always in the Orchestrator's context
- FSD layer rules and Zustand/TanStack state-split conventions are always enforced
- No agent needs to be re-briefed on project architecture mid-session

`CLAUDE.md` is the lowest-cost, highest-leverage context mechanism in Claude Code — one file that every agent instance inherits automatically, with no prompt tokens spent re-explaining it.

#### 2. Skills (`.claude/skills/*.md`) — Expert Context Injection

Claude Code's skill system allows `.md` files registered in `.claude/skills/` to be invoked via the `Skill` tool. When the Orchestrator spawns a converter agent, it invokes the relevant skill, which injects that skill's full conversion instructions into the agent's context.

In this compiler, each of the 16 skill files serves as the **system-level expertise** for its agent:

```
Skill invocation:  Skill({ skill: "skill-charts-xy" })
                          ↓
Claude injects:   skill-charts-xy.md content into agent context
                  + registry/by-skill/skill-charts-xy.json (2 elements)
                  + build-plan section (this app's chart-xy elements only)
```

Skills are what make it possible to have specialist agents without re-writing the same Visx conversion instructions into every agent prompt. The skill file is written once; every future chart-xy conversion across every Streamlit app reuses it.

#### 3. The `Agent` Tool — Spawning Workers and Parallelism

The `Agent` tool is the core primitive that makes Orchestrator-Worker and Fork-Join possible. The Orchestrator reads `skills_required` from `build-plan.json` and spawns one agent per skill:

```javascript
// Orchestrator logic (conceptual — Claude Code executes this natively)
const plan = JSON.parse(read("build-plan.json"));

// Phase 3: Fork — spawn all converter agents in parallel
const converterAgents = plan.skills_required.map(skill =>
  Agent({
    description: `Convert ${skill} elements`,
    subagent_type: "claude",
    run_in_background: true,           // ← parallel execution
    prompt: buildPrompt(skill, plan.by_skill[skill]),
  })
);

// Phase 4: Join — Composer runs after all converters complete
// (notified automatically when background agents finish)
Agent({
  description: "Compose React page tree",
  subagent_type: "claude",
  prompt: composePrompt(plan),
});
```

Key `Agent` tool behaviors that the pipeline relies on:

| Behavior | How the Pipeline Uses It |
|---|---|
| `run_in_background: true` | Phase 3 converter agents run in parallel; Orchestrator is notified when all complete — no polling |
| Each agent gets its own isolated context window | Converter agents have no knowledge of other skills; prevents context bleed between domains |
| Agents communicate via tool calls (Read, Write) | The Blackboard pattern — agents write `.tsx` files; next-phase agents Read them |
| Parent agent waits for background completion | Orchestrator naturally blocks Phase 4 (Compose) until all Phase 3 agents notify completion |
| `isolation: "worktree"` (optional) | Can isolate each converter to its own git worktree branch, merging on completion |

#### 4. `PostToolUse` Hooks — The Live Compilation Trigger

Hooks are configured in `.claude/settings.json` and execute shell commands automatically after specific Claude tool calls. The compiler uses a `PostToolUse` hook on the `Write` tool to trigger the pipeline whenever a Streamlit `.py` file is written:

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
          }
        ]
      }
    ]
  }
}
```

The hook fires **after Claude's Write tool completes** — meaning the Streamlit `.py` file is fully written before `trigger.js` runs. This makes the compilation loop zero-friction: writing a Streamlit file is the compile command.

`trigger.js` is intentionally thin — it reads the changed file path, validates it matches `streamlit/*.py`, and hands control to the Orchestrator agent. All compilation logic stays inside Claude agents, not in Node.js.

#### 5. MCP Servers — Extending Claude's Tool Access

MCP (Model Context Protocol) is Anthropic's standard for giving Claude access to external systems via structured tool interfaces. The compiler uses two MCP servers:

**Snowflake MCP** adds tools like `snowflake_describe_table`, `snowflake_run_query`, and `snowflake_list_columns` to Claude's tool set. The Analyzer agent calls these during Phase 1 to infer column types from Snowflake schemas — eliminating manual TypeScript type annotation and making Visx scale type selection automatic.

**Filesystem MCP** adds fine-grained file-watching and directory-listing tools beyond what Claude's native `Read`/`Write` provide. The Validator agent uses it to enumerate all generated `.tsx` files in `react-app/src/` without shell commands, keeping the validation step sandboxed.

MCP tools appear to Claude as native tools — indistinguishable from `Read`, `Write`, or `Bash`. No special agent configuration is needed; the MCP server is registered once in `.claude/settings.json` and available to all agents in the session.

#### 6. Context Window — Why the Registry Architecture Exists

Every Claude agent has a finite context window. The registry architecture exists entirely to serve this constraint. If the Orchestrator passed the full 100-element `by-element.json` to every converter agent, each agent would consume ~30–40% of its context window on irrelevant element definitions before writing a single line of React.

The progressive narrowing chain keeps each agent's injected data proportional to its actual workload:

```
Full registry:       ~100 elements × ~200 tokens each  =  ~20,000 tokens
Conversion manifest: ~12 elements  × ~300 tokens each  =  ~3,600 tokens
Build-plan section:  ~2 elements   × ~400 tokens each  =  ~800 tokens   ← what skill-charts-xy sees
```

The `by-skill/*.json` files are pre-computed registry slices specifically to make this injection cheap and reliable — no agent needs to filter the full registry at runtime.

---

### How All Six Primitives Connect in a Single Compilation Run

```
[Developer writes streamlit/dashboard.py via Claude Code Write tool]
                    │
    ┌───────────────▼───────────────┐
    │  PostToolUse Hook fires        │  ← .claude/settings.json (native Claude Code)
    │  trigger.js invoked           │
    └───────────────┬───────────────┘
                    │
    ┌───────────────▼───────────────────────────────────────────┐
    │  Orchestrator Agent                                        │
    │  Context: CLAUDE.md + skill catalog                       │  ← CLAUDE.md (always-on)
    │                                                           │
    │  Phase 1: Spawns Analyzer Agent (foreground)             │  ← Agent tool
    │    Analyzer reads streamlit/dashboard.py                 │  ← Read tool
    │    Analyzer calls snowflake_describe_table               │  ← Snowflake MCP
    │    Analyzer writes conversion-manifest.json              │  ← Write tool (Blackboard)
    │                                                           │
    │  Phase 2: Spawns Planner Agent (foreground)              │  ← Agent tool
    │    Planner reads conversion-manifest.json                │  ← Read tool (Blackboard)
    │    Planner reads by-element.json                         │  ← Read tool (Registry)
    │    Planner writes build-plan.json                        │  ← Write tool (Blackboard)
    │                                                           │
    │  Phase 3: Reads skills_required from build-plan          │
    │    Spawns skill-charts-xy agent (background)             │  ← Agent tool + Skill
    │    Spawns skill-widgets agent (background)               │  ← Agent tool + Skill
    │    Spawns skill-state agent (background)                 │  ← Agent tool + Skill
    │    [all three run in parallel — notified on completion]  │
    │    Each agent: reads its build-plan section              │  ← Read tool (Blackboard)
    │    Each agent: reads its by-skill slice                  │  ← Read tool (Registry)
    │    Each agent: writes .tsx files to react-app/src/       │  ← Write tool (Blackboard)
    │                                                           │
    │  Phase 4: Spawns Composer Agent (foreground)             │  ← Agent tool
    │    Reads all converter output .tsx files                 │  ← Read tool (Blackboard)
    │    Writes app/ + pages/ FSD layers                       │  ← Write tool
    │                                                           │
    │  Phase 5: Spawns Validator Agent (foreground)            │  ← Agent tool
    │    Lists react-app/src/ files                            │  ← Filesystem MCP
    │    Runs tsc --noEmit                                     │  ← Bash tool
    │    On error: reports to Orchestrator → targeted re-run   │  ← Supervisor pattern
    └───────────────────────────────────────────────────────────┘
```

Every arrow in this diagram corresponds to a **native Claude Code primitive**. The registry, build-plan, and manifest are the data layer that makes those primitives compose into a compiler.

---

## Hook-Driven Compilation Loop

The live compilation loop is wired through Claude Code's PostToolUse hook system. When any `.py` file is written to `streamlit/`, a hook fires the orchestrator automatically.

### `.claude/settings.json`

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
          }
        ]
      }
    ]
  }
}
```

`trigger.js` reads the changed file path, calls the Analyzer agent to update `conversion-manifest.json` for only the changed file, then runs only the pipeline phases affected by the change (incremental compilation).

---

## MCP Integration

### Snowflake MCP (`compiler/mcp/snowflake.json`)

**Used in**: Phase 1 (Analyze), Phase 3 `skill-connections`

- **Schema introspection**: Given a `st.connection("snowflake")` call with a SQL query, the Snowflake MCP reads the result schema (column names, types) and generates matching TypeScript interfaces automatically.
- **Type-safe TanStack Query hooks**: `skill-connections` uses the inferred schema to generate hooks in `shared/api/` with full TypeScript generics — no manual type annotation needed.
- **Column type hints for charts**: The Analyzer agent queries column types to help `skill-charts` pick correct Visx scale types (scaleTime, scaleLinear, scaleBand).

### Filesystem MCP (`compiler/mcp/filesystem.json`)

**Used in**: Trigger layer, Phase 5 (Validate)

- **Watch trigger**: Monitors `streamlit/` for `.py` file saves and fires the PostToolUse hook.
- **Validator read access**: Gives the Validator agent direct read access to `react-app/src/` without requiring Bash shell calls, keeping the validation step sandboxed.

---

## Data Architecture — Star Schema, LCAG, and the Micro-Cube Pattern

### Philosophy

Snowflake is fast at aggregation but has per-query latency overhead (network, compilation, warehouse cold start). A naïve conversion of a Streamlit app would fire one Snowflake query per chart — five charts on a page means five round trips, five opportunities for latency to stack, and no shared state for cross-filtering. The data architecture here is designed around a single principle: **fetch once at the right grain, filter everything client-side**.

This section defines the data model standards, the LCAG calculation, the micro-cube pattern, and the new `skill-data-model` that validates feasibility before compilation runs.

---

### Star Schema Standard

All data models feeding the compiled React app must conform to a **star schema** (or constellation of star schemas for multi-fact-table pages). Rules:

**Fact tables:**
- Contain numeric measures only (revenue, quantity, duration, count) plus foreign keys to dimension tables
- As narrow as possible — no embedded dimension attributes, no redundant columns
- Named for the business event they record: `fct_orders`, `fct_sessions`, `fct_inventory_snapshots`

**Dimension tables:**
- Contain descriptive attributes for a single business entity
- Standardized and reused across fact tables — one `dim_date`, one `dim_customer`, one `dim_product`
- Surrogate key as primary key; natural/business keys stored as attributes
- Named `dim_*` by convention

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

Narrow fact tables minimize the LCAG query width. Standardized dimensions mean dimension filters (e.g., `dim_date.year = 2026`) work identically across all fact tables in the app.

---

### LCAG — Lowest Common Aggregation Grain

The **LCAG** for a page is the set of dimension columns that satisfies every chart on that page simultaneously at its most granular display level. It is the union of all dimension columns across all queries on a page, resolved to the finest grain required by any single chart.

**Example — Sales Dashboard page with three charts:**

| Chart | Display Grain | Dimensions Required |
|---|---|---|
| Revenue by month (line chart) | Month | `dim_date.month`, `dim_date.year` |
| Revenue by region (bar chart) | Region | `dim_region.region_name` |
| Revenue by product × region (scatter) | Product + Region | `dim_product.product_name`, `dim_region.region_name` |

**LCAG = union of all required dimensions at the finest grain:**
`dim_date.date` (day-level for month roll-up) + `dim_region.region_name` + `dim_product.product_name`

The LCAG query against the star schema:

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

This single query feeds all three charts. When the user clicks a region on the bar chart, all three charts re-filter from the already-cached result — no new Snowflake query.

---

### The Micro-Cube Pattern

A **micro-cube** is the LCAG dataset for a single page, fetched once on page load and cached by TanStack Query. It is the client-side in-memory representation of everything a page needs.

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

**Why DuckDB-WASM?**

JavaScript `Array.filter()` on a 100k-row micro-cube with multiple active filters (region AND product AND date range) requires chained filter passes and custom comparison logic. DuckDB-WASM replaces this with a single SQL `WHERE` clause executed by a compiled WASM query engine — sub-millisecond for datasets up to several million rows in memory. It also handles aggregation, so charts that display rolled-up data (monthly totals) can re-aggregate client-side without a Snowflake round trip.

Cross-filter sequence with DuckDB-WASM:
```
User clicks "US" on region bar chart
  → Zustand: setFilter({ region: 'US' })
  → useFilteredData hook rebuilds SQL WHERE clause
  → DuckDB-WASM: SELECT ... FROM micro_cube WHERE region_name = 'US'
  → All Visx charts receive new filtered result slice
  → Re-render completes in < 100ms
```

**Sub-3-second guarantee breakdown:**

| Phase | Target | Mechanism |
|---|---|---|
| Initial page LCAG query (Snowflake) | < 2.5s | Snowflake warehouse sizing + clustering keys on dimension foreign keys |
| TanStack Query hydration | < 100ms | JSON parse + DuckDB-WASM table load |
| Cross-filter (client-side) | < 100ms | DuckDB-WASM SQL on in-memory table |
| Drill-down (new Snowflake query) | < 2.5s | Finer-grain LCAG query with pre-applied filters as WHERE predicates |

---

### Data Flow in Code

**`shared/api/` — TanStack Query hooks (generated by `skill-connections`)**

```typescript
// shared/api/useSalesDashboardCube.ts
// Generated by skill-connections from the LCAG definition in data-model-assessment.json

export const SALES_DASHBOARD_LCAG_QUERY = `
  SELECT d.date, d.month, d.year, r.region_name, p.product_name,
         SUM(f.revenue) AS revenue, SUM(f.units) AS units
  FROM   fct_sales f
  JOIN   dim_date    d ON f.date_key    = d.date_key
  JOIN   dim_region  r ON f.region_key  = r.region_key
  JOIN   dim_product p ON f.product_key = p.product_key
  GROUP  BY d.date, d.month, d.year, r.region_name, p.product_name
`;

export function useSalesDashboardCube() {
  return useQuery({
    queryKey:  ['sales-dashboard-cube'],
    queryFn:   () => snowflakeQuery<SalesRow>(SALES_DASHBOARD_LCAG_QUERY),
    staleTime: 5 * 60 * 1000,   // 5-minute cache; tune per page freshness requirement
    gcTime:    30 * 60 * 1000,  // keep in memory for 30 minutes
  });
}
```

**`shared/lib/` — DuckDB-WASM micro-cube engine**

```typescript
// shared/lib/microCube.ts
import * as duckdb from '@duckdb/duckdb-wasm';

export class MicroCube<T> {
  private db: duckdb.AsyncDuckDB;
  private tableName: string;

  async load(data: T[], tableName: string) {
    this.tableName = tableName;
    // Loads the TanStack Query result into an in-memory DuckDB table
    await this.db.insertJSONRows(tableName, data);
  }

  async query(sql: string): Promise<T[]> {
    const conn = await this.db.connect();
    const result = await conn.query(sql);
    return result.toArray() as T[];
  }
}
```

**`shared/lib/stores/` — Zustand filter store**

```typescript
// shared/lib/stores/dashboardFilterStore.ts
interface FilterState {
  region:     string | null;
  product:    string | null;
  dateRange:  [string, string] | null;
  setFilter:  (key: keyof Omit<FilterState, 'setFilter' | 'clearAll'>, value: any) => void;
  clearAll:   () => void;
}

export const useDashboardFilterStore = create<FilterState>((set) => ({
  region:    null,
  product:   null,
  dateRange: null,
  setFilter: (key, value) => set({ [key]: value }),
  clearAll:  () => set({ region: null, product: null, dateRange: null }),
}));
```

**`features/` — Cross-filter hook (generated by `skill-state` + `skill-data-model`)**

```typescript
// features/useCrossFilter/model/useCrossFilter.ts
export function useCrossFilter(cube: MicroCube<SalesRow>) {
  const { region, product, dateRange } = useDashboardFilterStore();

  return useQuery({
    queryKey: ['cross-filter', region, product, dateRange],
    queryFn: () => {
      const conditions: string[] = [];
      if (region)    conditions.push(`region_name = '${region}'`);
      if (product)   conditions.push(`product_name = '${product}'`);
      if (dateRange) conditions.push(`date BETWEEN '${dateRange[0]}' AND '${dateRange[1]}'`);
      const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
      return cube.query(`SELECT * FROM sales_cube ${where}`);
    },
    enabled: !!cube,
    staleTime: Infinity,  // data never stale — it's in-memory, filter is the only variable
  });
}
```

---

### `skill-data-model` — Data Model Assessment Skill (Skill #17)

This skill runs **before or during Phase 1 (Analyze)** as a pre-compilation assessment. It produces `compiler/orchestrator/data-model-assessment.json`, which `skill-connections` reads when generating TanStack Query hooks and which the Orchestrator uses to validate feasibility before proceeding.

**What it does:**

1. **Inventory all data queries** — reads all `st.connection.query()` and raw SQL calls from the Streamlit source
2. **Describe underlying tables** — calls Snowflake MCP (`snowflake_describe_table`, `snowflake_row_count`, `snowflake_column_cardinality`) to understand schema and size
3. **Group queries by page** — maps each query to the Streamlit page it lives on
4. **Compute the LCAG per page** — unions all dimension columns across queries on each page; resolves to the finest grain required by any chart
5. **Estimate micro-cube size** — estimates row count and memory footprint at the LCAG grain
6. **Validate star schema compliance** — checks fact/dimension separation, narrow table rules, dimension standardization
7. **Score performance feasibility** — flags pages where the LCAG query is likely to exceed 3 seconds or the micro-cube exceeds memory thresholds
8. **Generate the LCAG SQL** — produces the optimized LCAG query for each page, ready for `skill-connections` to wrap in a TanStack Query hook
9. **Recommend Snowflake optimizations** — clustering keys, materialized views, Search Optimization Service, or query rewrites

**Output — `data-model-assessment.json`:**

```json
{
  "assessed_at": "2026-05-18T00:00:00Z",
  "pages": {
    "sales_dashboard": {
      "feasibility": "pass",
      "lcag": {
        "dimensions": ["date", "month", "year", "region_name", "product_name"],
        "measures":   ["revenue", "units"],
        "estimated_rows": 85000,
        "estimated_mb":   12,
        "estimated_query_ms": 1800
      },
      "lcag_sql": "SELECT d.date, d.month, ...",
      "star_schema": {
        "fact_tables":      ["fct_sales"],
        "dimension_tables": ["dim_date", "dim_region", "dim_product"],
        "compliance":       "pass",
        "warnings":         []
      },
      "snowflake_optimizations": [
        "Add clustering key on fct_sales(date_key, region_key) — improves LCAG scan by ~60%",
        "dim_product.subcategory has cardinality 4 — safe for cross-filter"
      ]
    },
    "inventory_dashboard": {
      "feasibility": "warn",
      "lcag": {
        "dimensions": ["date", "warehouse", "sku", "supplier"],
        "measures":   ["stock_level", "reorder_qty"],
        "estimated_rows": 4200000,
        "estimated_mb":   580,
        "estimated_query_ms": 7200
      },
      "warnings": [
        "LCAG estimated at 4.2M rows — exceeds 1M row client-side threshold",
        "Estimated query time 7.2s exceeds 3s target",
        "Recommend: pre-aggregate to weekly grain or add warehouse-level materialized view"
      ],
      "recommendations": [
        "Create materialized view: mv_inventory_weekly aggregated at (week, warehouse, sku)",
        "Use weekly grain as LCAG — reduces rows to ~210k, query to ~900ms",
        "Add drill-down path: weekly → daily LCAG query triggered on chart click"
      ]
    }
  },
  "global": {
    "star_schema_compliance": "pass",
    "shared_dimensions": ["dim_date", "dim_region"],
    "cross_page_filter_compatible": true
  }
}
```

**Feasibility thresholds:**

| Metric | Pass | Warn | Fail |
|---|---|---|---|
| LCAG row count | < 500k | 500k – 2M | > 2M |
| Estimated LCAG query time | < 2.5s | 2.5s – 5s | > 5s |
| Micro-cube memory (client) | < 100 MB | 100 – 300 MB | > 300 MB |
| Dimension cardinality (any single dim) | < 5k | 5k – 50k | > 50k |
| Star schema compliance | Pass | Partial (denorm detected) | Fail (flat table) |

When any metric is `warn` or `fail`, the skill produces actionable recommendations before the Orchestrator proceeds. A `fail` on any page halts compilation and requires the data model to be resolved first.

---

### Updated Stack — DuckDB-WASM Addition

Add to the React app dependencies:

```bash
npm install @duckdb/duckdb-wasm
```

| Library | Purpose |
|---|---|
| **@duckdb/duckdb-wasm** | In-browser SQL engine for client-side cross-filtering and re-aggregation of micro-cube data; replaces JavaScript array filtering for all Zustand-driven cross-filter operations |

---

## Feature-Sliced Design — Generated React App

FSD organizes code by business domain, not by technical type. The layer hierarchy enforces a strict import direction: each layer may only import from layers below it.

```
app/          ← imports from: pages, shared
  providers/  # QueryClientProvider, ZustandProvider, theme
  router/     # React Router or TanStack Router config
  styles/     # Global CSS, Tailwind base

pages/        ← imports from: widgets, features, entities, shared
  DashboardPage/
  DetailPage/

widgets/      ← imports from: features, entities, shared
  DataTable/        # st.dataframe → TanStack Table widget
  ChartSection/     # st.line_chart grouping → Visx widget
  FilterSidebar/    # st.sidebar → Zustand-connected sidebar

features/     ← imports from: entities, shared
  useChartFilter/   # filter state + TanStack Query integration
  useTableExport/   # CSV export feature

entities/     ← imports from: shared
  DataRecord/       # TypeScript types inferred from Snowflake MCP

shared/       ← no imports from other layers
  ui/         # Reusable presentational components (NextUI wrappers, MagicUI)
  api/        # TanStack Query hooks, Snowflake API clients
  lib/        # Pure utilities (formatters, date helpers)
  config/     # Environment variables, constants
  types/      # Global TypeScript types
```

**Streamlit page = FSD page.** Streamlit sidebar = FSD widget. Streamlit interactive widget cluster = FSD feature. Snowflake query result = FSD entity.

---

## Element Conversion Example: `st.line_chart` → Visx

### Input (Streamlit Python)

```python
import pandas as pd
import streamlit as st
from numpy.random import default_rng as rng

df = pd.DataFrame({
    "col1": list(range(20)) * 3,
    "col2": rng(0).standard_normal(60),
    "col3": ["a"] * 20 + ["b"] * 20 + ["c"] * 20,
})

st.line_chart(df, x="col1", y="col2", color="col3")
```

### What the Compiler Detects (Analyzer output)

```json
{
  "element": "st.line_chart",
  "skill": "skill-charts",
  "props": { "x": "col1", "y": "col2", "color": "col3" },
  "dataSource": "inline_dataframe",
  "fsdLayer": "widgets",
  "destination": "react-app/src/widgets/LineChartWidget/"
}
```

### Generated Output (Visx React Component)

```tsx
// react-app/src/widgets/LineChartWidget/ui/LineChartWidget.tsx
import { LinePath } from "@visx/shape";
import { scaleLinear, scaleBand } from "@visx/scale";
import { Group } from "@visx/group";
import { curveMonotoneX } from "@visx/curve";
import { useLineChartData } from "../model/useLineChartData";

const COLORS: Record<string, string> = { a: "#6366f1", b: "#f59e0b", c: "#10b981" };

export function LineChartWidget({ width = 600, height = 300 }) {
  const { data, groups, xDomain, yDomain } = useLineChartData();

  const xScale = scaleLinear({ domain: xDomain, range: [0, width] });
  const yScale = scaleLinear({ domain: yDomain, range: [height, 0] });

  return (
    <svg width={width} height={height}>
      <Group>
        {groups.map((groupKey) => (
          <LinePath
            key={groupKey}
            data={data.filter((d) => d.col3 === groupKey)}
            x={(d) => xScale(d.col1)}
            y={(d) => yScale(d.col2)}
            stroke={COLORS[groupKey]}
            strokeWidth={2}
            curve={curveMonotoneX}
          />
        ))}
      </Group>
    </svg>
  );
}
```

Key decisions made automatically by `skill-charts`:
- `color` parameter → separate `LinePath` per group, color mapped to a palette
- Inline DataFrame → data co-located in `model/useLineChartData.ts` (for later swap to TanStack Query when data moves to Snowflake)
- `scaleLinear` for numeric axes; would switch to `scaleTime` if col1 were datetime (Snowflake MCP informs this)
- Framer Motion `motion.svg` wrapper added by Composer for entrance animation

---

## Agentic Orchestration Patterns Reference

### Named Patterns (Formal)

| Pattern | Origin | Where Applied in This Compiler | Why Selected |
|---|---|---|---|
| **Orchestrator-Worker** | Modern LLM agent systems | Entire pipeline — Orchestrator delegates to all worker agents | Workers have heterogeneous, non-overlapping domains; one coordinator holds global plan without ballooning any single context window |
| **Sequential Pipeline** | Classic ETL / data engineering | Phases 1→2 and 4→5 (serial transitions) | Strict data dependencies between these phases make parallelism impossible; serial execution guarantees deterministic, reproducible output |
| **Fork-Join (Fan-Out/Fan-In)** | Parallel computing; also called MapReduce | Phase 3: up to 9 parallel converter agents; Phase 4: Composer joins all outputs | Element category conversions are fully independent; Fork-Join reduces compile time from O(n×T) to O(T) — time of slowest single converter |
| **Blackboard** | AI systems (HEARSAY-II, 1970s) | All phases — file-based communication only; no agent-to-agent calls | Decouples agents completely; enables Phase 3 parallelism without locks; makes every intermediate state inspectable without special tooling |
| **Supervisor with Feedback Loop** | Fault-tolerant distributed systems | Phase 5 Validator → Orchestrator → targeted agent re-dispatch | TypeScript errors are localizable to specific converter agents; Supervisor pattern makes recovery O(1) in broken agents, not O(n) in pipeline cost |

### Supporting Patterns (Implementation-Level)

| Pattern | Where Used | Why |
|---|---|---|
| **Registry-driven routing** | Orchestrator → Planner (Phase 2) | Element-to-React mapping is data (`registry.json`), not code; adding a new element requires a JSON entry + template, not a new skill or agent |
| **Incremental re-run** | `compiler/orchestrator/trigger.js` | On a single-file change, only the affected element categories re-run Phase 3; Phases 1→2 update only the changed manifest entries |
| **PostToolUse event hook** | Streamlit `.py` write → pipeline trigger | Zero-friction live compilation loop; no manual compile command; hooks fire automatically from within Claude Code's tool system |
| **MCP schema introspection** | Phase 1 (Analyze) + `skill-connections` | TypeScript types and Visx scale choices flow from live Snowflake schema, not manual annotation; types are always correct by construction |

---

## Getting Started

### 1. Scaffold the compiler structure

```
compiler/orchestrator/
compiler/skills/
compiler/agents/
compiler/registry/registry.json
compiler/templates/
compiler/mcp/
streamlit/
react-app/
```

### 2. Initialize the React app

```bash
cd react-app
npm create vite@latest . -- --template react-ts
npm install zustand @tanstack/react-query @tanstack/react-table @tanstack/react-virtual
npm install @visx/shape @visx/scale @visx/group @visx/curve @visx/axis @visx/grid
npm install @nextui-org/react framer-motion
npm install react-hook-form zod @hookform/resolvers
npm install sonner lucide-react tailwindcss autoprefixer postcss
npm install nuqs cmdk embla-carousel-react
```

### 3. Build the element registry

Populate `compiler/registry/registry.json` with entries for each of the 14 Streamlit API categories and their ~80 elements, mapping each to skill + template + FSD layer.

### 4. Author the 9 skill files

Each skill file in `compiler/skills/` is a Claude Code skill prompt that instructs a converter agent how to translate its element category. Skills share the registry for element-specific template routing.

### 5. Wire the hooks

Configure `.claude/settings.json` with the PostToolUse hook, implement `compiler/orchestrator/trigger.js`, and add the Snowflake + Filesystem MCP configs.

### 6. Run the compiler on a test case

Drop a Streamlit `.py` file into `streamlit/`, write it via Claude Code, and watch the hook fire the pipeline. Validate the output in `react-app/src/`.

---

## Roadmap

- [ ] `compiler/registry/registry.json` — initial 80-element mapping
- [ ] 9 category skill files authored and registered in `.claude/skills/`
- [ ] Analyzer agent (Python AST parser prompt)
- [ ] Planner agent
- [ ] Composer agent (FSD assembly, provider wiring)
- [ ] Validator agent (tsc --noEmit feedback loop)
- [ ] `compiler/orchestrator/trigger.js` (incremental pipeline runner)
- [ ] Snowflake MCP config + schema introspection integration
- [ ] Filesystem MCP config + watch trigger
- [ ] React app scaffold with full dependency install
- [ ] First end-to-end test: `st.line_chart` → Visx LineChartWidget
- [ ] Element template library (one `.tsx` template per Streamlit element)
#   s t r e a m l i t - r e a c t - a i - c o m p i l e r  
 