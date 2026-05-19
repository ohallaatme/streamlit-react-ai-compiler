---
name: skill-text
version: 1.0
model: sonnet-4-6
elements: [st.write, st.title, st.header, st.subheader, st.markdown, st.badge, st.caption, st.code, st.latex, st.text, st.divider]
fsd_layer: widgets
registry_slice: compiler/registry/by-skill/skill-text.json
---

## Purpose

Convert all Streamlit text and display primitives into React components. Text elements range from polymorphic `st.write` (which dispatches on argument type) to typed heading levels, Markdown rendering, code blocks with syntax highlighting, LaTeX math, and structural dividers. All outputs land in the `widgets` FSD layer as presentational leaf components. No data fetching occurs in text components — all content is passed via props.

---

## Input — Build Plan Section

The Planner emits a `build-plan.json` section keyed by skill. The text slice contains:

```jsonc
{
  "skill": "skill-text",
  "fsd_layer": "widgets",
  "elements": [
    {
      "streamlit_call": "st.title('Sales Dashboard')",
      "element": "st.title",
      "props": { "text": "Sales Dashboard" },
      "output_file": "react-app/src/widgets/DashboardTitle.tsx"
    },
    {
      "streamlit_call": "st.write(df)",
      "element": "st.write",
      "props": { "value_type": "dataframe", "var": "df" },
      "output_file": "react-app/src/widgets/SummaryWrite.tsx"
    },
    {
      "streamlit_call": "st.code(sql_query, language='sql')",
      "element": "st.code",
      "props": { "language": "sql", "var": "sql_query" },
      "output_file": "react-app/src/widgets/QueryCodeBlock.tsx"
    }
    // ... additional text elements
  ]
}
```

Read `compiler/registry/by-skill/skill-text.json` for the full template → output mapping.

---

## Conversion Patterns

### st.write — Polymorphic dispatcher

`st.write` is the most common Streamlit call. It dispatches on the runtime type of its argument. The compiler must infer the type from the Streamlit source (variable type annotations, preceding assignments, or explicit literals).

```typescript
// text/Write.tsx — dispatches at render time based on value shape
function Write({ value }: { value: unknown }) {
  // String → ReactMarkdown (supports GFM, links, bold, italic)
  if (typeof value === 'string') {
    return <ReactMarkdown remarkPlugins={[remarkGfm]}>{value}</ReactMarkdown>;
  }
  // DataFrame / array of objects → Dataframe widget (skill-data)
  if (Array.isArray(value) || isDataFrameShape(value)) {
    return <Dataframe data={value as Record<string, unknown>[]} />;
  }
  // Altair / Vega-Lite / Plotly spec object → ChartRouter (skill-charts-spec)
  if (isChartSpec(value)) {
    return <ChartRouter spec={value} />;
  }
  // Plain object → react-json-view
  if (typeof value === 'object' && value !== null) {
    return <ReactJson src={value as object} />;
  }
  // Primitive fallback
  return <span className="text-default-700">{String(value)}</span>;
}
```

Type-guard helpers (`isDataFrameShape`, `isChartSpec`) are generated into `react-app/src/shared/lib/typeGuards.ts`.

When the compiler can statically determine the argument type from the build plan, emit the specific component directly rather than the polymorphic `Write` dispatcher — this is preferred for performance.

### st.title / st.header / st.subheader → NextUI heading hierarchy

```typescript
// st.title('My Title') → h1 with anchor
import { title } from '@nextui-org/react'; // NextUI typography utility

// st.title
<h1 className="text-4xl font-bold tracking-tight text-foreground">{text}</h1>

// st.header
<h2 className="text-2xl font-semibold text-foreground mt-6">{text}</h2>

// st.subheader
<h3 className="text-xl font-medium text-foreground mt-4">{text}</h3>
```

Heading elements also accept an optional `anchor` prop (Streamlit `anchor=` parameter). When `anchor` is set, wrap in a `<section id={anchor}>` for scroll-target linking.

Use templates `text/Title.tsx`, `text/Header.tsx`, `text/Subheader.tsx`.

### st.markdown → ReactMarkdown with remark-gfm

```typescript
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw'; // only when unsafe_allow_html=True

// st.markdown(content)
<ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>

// st.markdown(content, unsafe_allow_html=True)
<ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeRaw]}>
  {content}
</ReactMarkdown>
```

`unsafe_allow_html=True` → add `rehype-raw` plugin. Warn in the signal file that raw HTML is rendered.

Use template `text/Markdown.tsx`.

### st.badge → NextUI Chip

```typescript
import { Chip } from '@nextui-org/react';

// st.badge(label, color)
// Streamlit color mapping: 'green'→'success', 'red'→'danger', 'blue'→'primary',
// 'orange'→'warning', 'gray'→'default'
<Chip color={mappedColor} variant="flat">{label}</Chip>
```

Use template `text/Badge.tsx`.

### st.caption → muted small text

```typescript
// st.caption('Last updated: 5 min ago')
<p className="text-sm text-default-400">{text}</p>
```

Use template `text/Caption.tsx`. No external dependency required.

### st.code → react-syntax-highlighter (Prism)

```typescript
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';

// st.code(query, language='sql', line_numbers=True)
<SyntaxHighlighter
  language={language}
  style={vscDarkPlus}
  showLineNumbers={lineNumbers}
  className="rounded-lg"
>
  {code}
</SyntaxHighlighter>
```

Supported language passthrough: `python`, `sql`, `json`, `bash`, `typescript`, `javascript`. Default language when Streamlit omits it: `python`.

Use template `text/CodeBlock.tsx`.

### st.latex → react-katex

```typescript
import { BlockMath, InlineMath } from 'react-katex';
import 'katex/dist/katex.min.css';

// st.latex(r'\sum_{i=0}^{n} x_i') → block display
<BlockMath math={latexString} />

// Inline variant (when embedded inside st.write with $ delimiters)
<InlineMath math={latexString} />
```

Use template `text/Latex.tsx`. Import `katex/dist/katex.min.css` at the page level, not inside the component (CSS duplication avoidance).

### st.text → monospace preformatted

```typescript
// st.text('raw output string')
<pre className="font-mono text-sm bg-default-100 p-3 rounded-lg whitespace-pre-wrap">
  {text}
</pre>
```

Use template `text/MonoText.tsx`.

### st.divider → NextUI Divider

```typescript
import { Divider } from '@nextui-org/react';

// st.divider()
<Divider className="my-4" />
```

Use template `text/Divider.tsx`.

---

## Output — File Writing

Write all text components to `react-app/src/widgets/`. These are presentational leaf components — they receive all content via props and perform no side effects.

When `st.write` dispatches to a Dataframe or Chart, import those components from the appropriate FSD layer (`entities/` or `widgets/`), never inline their logic.

Naming convention: derive component name from surrounding context (e.g., `st.title` in a "Summary" page section → `SummaryTitle.tsx`). Fall back to the generic template name when context is absent.

---

## Hook Signal

After writing all text files, write:

```
compiler/orchestrator/signals/skill-text.done
```

Content: `{ "skill": "skill-text", "files_written": [...], "timestamp": "...", "warnings": [] }`

Add to `warnings` if `unsafe_allow_html=True` was detected in any `st.markdown` call.

---

## Gemini Review Trigger

Emit a review request to `compiler/orchestrator/signals/review-requests.json` when:

- `unsafe_allow_html=True` is present on any `st.markdown` (XSS risk).
- `st.write` is called with a chart spec (verify ChartRouter wiring is correct).
- More than 10 `st.write` calls are present with mixed argument types on a single page (dispatch complexity).

Review request format:
```json
{
  "skill": "skill-text",
  "reason": "unsafe_allow_html detected in markdown",
  "files": ["react-app/src/widgets/ReportMarkdown.tsx"]
}
```
