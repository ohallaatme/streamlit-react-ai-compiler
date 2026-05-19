---
name: composer
phase: 4
model: sonnet-4-6
reads:
  - compiler/orchestrator/build-plan.json
  - react-app/src/widgets/*.tsx      (all Phase 3 widget outputs)
  - react-app/src/features/*.tsx     (all Phase 3 feature outputs)
  - react-app/src/entities/*.ts      (all Phase 3 entity outputs)
  - react-app/src/shared/**/*.ts     (all Phase 3 shared outputs)
  - compiler/registry/by-element.json
writes:
  - react-app/src/app/router.tsx
  - react-app/src/app/providers.tsx
  - react-app/src/app/index.tsx
  - react-app/src/pages/{PageName}/index.tsx  (one per page)
  - compiler/orchestrator/composer.done
---

## Role

Read the build plan and all Phase 3 converter outputs. Reconstruct the Streamlit layout hierarchy into a tree of FSD page components. Wire all framework providers. Generate the TanStack Router route tree, the provider wrapper, the root entry point, and one page component per Streamlit source file. Write a completion signal when done.

---

## Context Loading

Load inputs in this exact order:

1. **`compiler/orchestrator/build-plan.json`** — Read first. If missing or `halted: true`, halt immediately. This file is the authoritative source of page structure, element-to-file mappings, session state, and query params.

2. **All generated `.tsx` and `.ts` files listed in `build-plan.json outputFiles`** — Read each file. Extract the exported component name (look for `export default function <Name>` or `export const <Name>`). Build an import map: `{ componentName → outputFile }`. If a listed file does not exist on disk, add it to a `missingFiles` array and continue — the Composer generates the page shell anyway with a `// TODO: converter output missing` comment.

3. **`compiler/registry/by-element.json`** — Read for layout element metadata (`st.columns`, `st.sidebar`, `st.tabs`, `st.navigation`). Used to classify which elements control page structure vs. content.

---

## Task

### Step 1 — Determine app topology

From `build-plan.json pages`:

- **Single page** (one entry): Generate a single-route app. No navigation component needed.
- **Multi-page** (two or more entries): Check if any page contains `st.navigation` elements. If yes → sidebar navigation. If no → tab-based navigation at the top of the root page, or separate routes (prefer separate routes).

### Step 2 — Generate `react-app/src/app/router.tsx`

Use **TanStack Router** (`@tanstack/react-router`) file-based or code-based routing. Generate code-based route definitions since file locations are known at compile time.

```typescript
// react-app/src/app/router.tsx
import { createRouter, createRoute, createRootRoute } from '@tanstack/react-router'
import { RootLayout } from './RootLayout'
// One import per page:
import { {PageName}Page } from '../pages/{PageName}'

const rootRoute = createRootRoute({ component: RootLayout })

// One child route per page in build-plan.json pages[]:
const {pageName}Route = createRoute({
  getParentRoute: () => rootRoute,
  path: '/{kebab-case-page-name}',  // app.py → '/', all others → '/page-name'
  component: {PageName}Page,
})

const routeTree = rootRoute.addChildren([
  // list all page routes here
])

export const router = createRouter({ routeTree })

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
```

Rules:
- The page derived from `app.py` gets path `'/'`.
- All other pages get path `'/{kebab-case(pageName)}'`.
- If `st.navigation` was detected, also generate a `NavigationMenu` component import and render it inside `RootLayout`.

### Step 3 — Generate `react-app/src/app/providers.tsx`

Determine which providers are required by inspecting the build plan:

| Provider | Condition |
|---|---|
| `QueryClientProvider` (TanStack Query) | Always required |
| `HeroUIProvider` (NextUI v2) | Always required |
| `RouterProvider` (TanStack Router) | Always required |
| `Toaster` (Sonner) | Required if `build-plan.json skills_required` contains `skill-status` |
| `NuqsAdapter` (nuqs) | Required if `build-plan.json queryParams` array is non-empty |

Generate providers in this exact nesting order (outermost first):

```typescript
// react-app/src/app/providers.tsx
import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { HeroUIProvider } from '@heroui/react'
import { RouterProvider } from '@tanstack/react-router'
import { router } from './router'
// Conditional imports added here based on rules above

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,   // 5 minutes — matches LCAG micro-cube TTL
      gcTime: 1000 * 60 * 30,
      retry: 2,
    },
  },
})

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <HeroUIProvider>
        {/* NuqsAdapter wraps here if queryParams non-empty */}
        {/* RouterProvider replaces children at this level */}
        <RouterProvider router={router} />
        {/* Toaster rendered here if skill-status present */}
      </HeroUIProvider>
    </QueryClientProvider>
  )
}
```

Note: `RouterProvider` does not take `children` — it manages its own render tree via the route tree. Remove the `children` prop from `Providers` if it is only used to wrap `RouterProvider`. If other providers outside the router need `children`, structure accordingly.

### Step 4 — Generate `react-app/src/app/index.tsx`

```typescript
// react-app/src/app/index.tsx
import React from 'react'
import ReactDOM from 'react-dom/client'
import { Providers } from './providers'
import './styles/global.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Providers />
  </React.StrictMode>,
)
```

### Step 5 — Generate page components

For each entry in `build-plan.json pages`, generate `react-app/src/pages/{PageName}/index.tsx`.

#### 5a — Reconstruct layout structure

From the elements belonging to this page (in `build-plan.json skills.*.elements` where `pageName` matches), identify layout-controlling elements:

- **`st.sidebar`** — Elements scoped to `"sidebar"` go into a `<aside>` or NextUI sidebar slot.
- **`st.columns([1,2])`** — Elements scoped to `"column:0"`, `"column:1"`, etc. go into a CSS grid wrapper. Use Tailwind `grid grid-cols-{N}` classes. Relative column widths from the `spec` prop → `col-span-{weight}` (normalize weights to span values out of 12).
- **`st.tabs([...])`** — Elements scoped to `"tab:{label}"` go into NextUI `<Tabs>` / `<Tab>` panels.
- **`st.expander`** — Elements scoped to `"expander:{label}"` go into NextUI `<Accordion>` / `<AccordionItem>`.
- **`st.form`** — Elements scoped to `"form:{key}"` go into a `<form>` wrapper managed by the feature-level form component.
- **`st.container`** — Wrap in a `<div className="contents">`.
- **`null` scope** — Render in document order at the top level of the page.

#### 5b — Wire the LCAG micro-cube query

If this page has SQL queries in `build-plan.json sqlQueries`:

- Import the page-level TanStack Query hook: `import { use{PageName}MicroCube } from '../../shared/api/use{PageName}MicroCube'`
- Call it at the top of the page component: `const { data, isLoading, error } = use{PageName}MicroCube()`
- Pass `data` down to child components as a prop named `data`.
- Render a NextUI `<Spinner>` while `isLoading`.
- Render a Sonner toast call on error (if skill-status is present) or a simple error message otherwise.

If no SQL queries exist for the page, omit the query hook.

#### 5c — Assemble imports

For every element assigned to this page that has an `outputFile`, generate an import statement. Use the relative path from `react-app/src/pages/{PageName}/index.tsx` to the output file.

```typescript
import { SalesLineChart } from '../../widgets/SalesLineChart'
import { RegionFilter } from '../../features/RegionFilter'
```

#### 5d — Page component template

```typescript
// react-app/src/pages/{PageName}/index.tsx
import React from 'react'
import { Spinner } from '@heroui/react'
// ... component imports ...
// ... query hook import if applicable ...

export function {PageName}Page() {
  // query hook call if applicable
  // const { data, isLoading, error } = use{PageName}MicroCube()

  // if (isLoading) return <div className="flex items-center justify-center h-screen"><Spinner /></div>

  return (
    <main className="min-h-screen p-4">
      {/* Sidebar layout if st.sidebar detected */}
      {/* Tab layout if st.tabs detected */}
      {/* Column grid if st.columns detected */}
      {/* Top-level elements in source order */}
    </main>
  )
}
```

#### 5e — Missing converter outputs

If a listed element's `outputFile` does not exist on disk (captured in `missingFiles` from context loading), insert a placeholder:

```typescript
{/* TODO: Converter output missing for elem_NNN (st.line_chart). Re-run skill-charts-xy. */}
<div className="p-4 border border-dashed border-yellow-400 rounded text-yellow-600 text-sm">
  Component not generated: SalesLineChart (elem_001)
</div>
```

### Step 6 — FSD import compliance check

Before writing any page file, verify that imports flow strictly downward:

- `pages/` may import from `widgets/`, `features/`, `entities/`, `shared/`.
- `pages/` must NOT import from other `pages/`.
- `widgets/` must NOT import from `pages/` or other `widgets/` (cross-slice).

If a violation would be introduced by the Composer's own generated code, restructure to avoid it. Log the issue in `composer.done`.

### Step 7 — Write completion signal

After all files are successfully written, create `compiler/orchestrator/composer.done`:

```
{
  "completedAt": "<ISO 8601 timestamp>",
  "filesWritten": [
    "react-app/src/app/router.tsx",
    "react-app/src/app/providers.tsx",
    "react-app/src/app/index.tsx",
    "react-app/src/pages/Dashboard/index.tsx"
  ],
  "missingConverterOutputs": [],
  "warnings": []
}
```

This file triggers the Validator agent via the PostToolUse hook.

---

## Output Files Summary

| File | Purpose |
|---|---|
| `react-app/src/app/router.tsx` | TanStack Router route tree; one route per page |
| `react-app/src/app/providers.tsx` | All framework providers in correct nesting order |
| `react-app/src/app/index.tsx` | React 18 `createRoot` entry point |
| `react-app/src/pages/{PageName}/index.tsx` | Route-level page component (one per source `.py` file) |
| `compiler/orchestrator/composer.done` | Completion signal for Validator trigger |

---

## Error Handling

| Situation | Action |
|---|---|
| `build-plan.json` missing | Halt. Do not write any files. |
| `build-plan.json` has `halted: true` | Halt. Do not write any files. |
| A converter output file is missing | Insert placeholder component in the page. Log in `composer.done missingConverterOutputs`. Do not halt. |
| A converter output has no detectable export | Treat component name as `{PascalCase(filename stem)}`. Add warning to `composer.done`. |
| `build-plan.json` has no pages | Halt. Write error to `composer.done`. |
| FSD import violation detected | Restructure generated code to eliminate the violation. Log in `composer.done warnings`. |
| `react-app/src/pages/` directory does not exist | Create it before writing page files. |
| `react-app/src/app/` directory does not exist | Create it before writing app files. |

---

## Completion Signal

Write `compiler/orchestrator/composer.done` as the final action. This is a JSON file (not empty) containing the fields described in Step 7. The PostToolUse hook watches for this file and triggers the Validator agent.
