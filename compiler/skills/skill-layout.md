---
name: skill-layout
version: 1.0
model: sonnet-4-6
elements: [st.columns, st.tabs, st.expander, st.sidebar, st.container, st.empty, st.popover, st.dialog, st.space, st.navigation, st.Page, st.page_link, st.switch_page]
fsd_layer: widgets
registry_slice: compiler/registry/by-skill/skill-layout.json
---

## Purpose

Convert all Streamlit layout, container, and navigation primitives into their React equivalents. Layout elements establish the structural skeleton of each page: columns become CSS Grid, tabs become NextUI Tabs, expanders become NextUI Accordion, the sidebar uses Zustand open/close state, and all navigation elements wire into TanStack Router's route tree. This skill writes to the `widgets` FSD layer except `st.navigation`/`st.Page`, which target the `app` layer.

---

## Input — Build Plan Section

The Planner emits a `build-plan.json` section keyed by skill. The layout slice contains:

```jsonc
{
  "skill": "skill-layout",
  "fsd_layer": "widgets",
  "elements": [
    {
      "streamlit_call": "st.columns([2, 1])",
      "element": "st.columns",
      "props": { "spec": [2, 1], "gap": "medium" },
      "children_ids": ["col-0", "col-1"],
      "output_file": "react-app/src/widgets/DashboardColumns.tsx"
    },
    {
      "streamlit_call": "st.tabs(['Overview', 'Detail'])",
      "element": "st.tabs",
      "props": { "tabs": ["Overview", "Detail"] },
      "children_ids": ["tab-overview", "tab-detail"],
      "output_file": "react-app/src/widgets/PageTabs.tsx"
    }
    // ... additional layout elements
  ],
  "navigation": {
    "pages": [
      { "label": "Home", "path": "/", "file": "streamlit/home.py" },
      { "label": "Analytics", "path": "/analytics", "file": "streamlit/analytics.py" }
    ],
    "output_file": "react-app/src/app/router.tsx"
  }
}
```

Read `compiler/registry/by-skill/skill-layout.json` for the full template → output mapping.

---

## Conversion Patterns

### st.columns → CSS Grid (Tailwind)

Equal columns: `st.columns(3)` → `grid grid-cols-3 gap-4`

Proportional columns: `st.columns([1, 2, 3])` → custom grid-template-columns with Tailwind `col-span-*`.

Gap mapping:
- `gap='small'` → `gap-2`
- `gap='medium'` (default) → `gap-4`
- `gap='large'` → `gap-6`

Use template `layout/Columns.tsx`. When `spec` is an array of unequal integers, compute total parts and assign `col-span-{n}` inside a `grid-cols-{total}` container. When `spec` is a single integer, emit `grid-cols-{n}`.

```typescript
// st.columns(3, gap='small')
<div className="grid grid-cols-3 gap-2">
  {children}
</div>

// st.columns([1, 2, 3], gap='large')
// total = 6, spans: 1, 2, 3
<div className="grid grid-cols-6 gap-6">
  <div className="col-span-1">{children[0]}</div>
  <div className="col-span-2">{children[1]}</div>
  <div className="col-span-3">{children[2]}</div>
</div>
```

### st.tabs → NextUI Tabs

```typescript
import { Tabs, Tab } from '@nextui-org/react';

// st.tabs(['Overview', 'Detail'])
<Tabs aria-label="Page tabs">
  <Tab key="overview" title="Overview">{/* children[0] */}</Tab>
  <Tab key="detail" title="Detail">{/* children[1] */}</Tab>
</Tabs>
```

Tab keys are slugified from the label string. Use template `layout/Tabs.tsx`.

### st.expander → NextUI Accordion + AutoAnimate

```typescript
import { Accordion, AccordionItem } from '@nextui-org/react';
import { useAutoAnimate } from '@formkit/auto-animate/react';

// st.expander('Filter Options', expanded=True)
function Expander({ label, defaultOpen, children }) {
  const [animRef] = useAutoAnimate();
  return (
    <Accordion defaultSelectedKeys={defaultOpen ? ['item-1'] : []}>
      <AccordionItem key="item-1" title={label}>
        <div ref={animRef}>{children}</div>
      </AccordionItem>
    </Accordion>
  );
}
```

`expanded=True` in Streamlit maps to `defaultSelectedKeys={['item-1']}`. Use template `layout/Expander.tsx`.

### st.sidebar → Zustand toggle

Sidebar open/close state lives in a shared `useDashboardStore`. The sidebar renders its children into a fixed side panel. Never put sidebar state in local component state.

```typescript
// In shared/lib/dashboardStore.ts (generated once per project)
interface DashboardStore {
  sidebarOpen: boolean;
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
}

// In sidebar component
const sidebarOpen = useDashboardStore(s => s.sidebarOpen);
```

Use template `layout/Sidebar.tsx`. The sidebar component is registered in the app shell (`react-app/src/app/`), not re-created per page.

### st.container → div / NextUI Card

`st.container(border=True)` → NextUI `<Card>` wrapper.
`st.container()` (no border) → plain `<div>` with optional padding.

```typescript
// st.container(border=True)
<Card className="p-4">{children}</Card>

// st.container()
<div className="p-4">{children}</div>
```

Use template `layout/Container.tsx`.

### st.empty → placeholder div with conditional render

`st.empty()` creates a placeholder that is later populated. In React, compile to a `<div>` that conditionally renders its children when they are non-null.

```typescript
function Empty({ children }: { children?: React.ReactNode }) {
  if (!children) return <div className="empty-placeholder" />;
  return <>{children}</>;
}
```

Use template `layout/Empty.tsx`.

### st.popover → NextUI Popover

```typescript
import { Popover, PopoverTrigger, PopoverContent } from '@nextui-org/react';

<Popover>
  <PopoverTrigger>{triggerElement}</PopoverTrigger>
  <PopoverContent>{children}</PopoverContent>
</Popover>
```

Use template `layout/Popover.tsx`.

### st.dialog → NextUI Modal

```typescript
import { Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, useDisclosure } from '@nextui-org/react';

const { isOpen, onOpen, onOpenChange } = useDisclosure();
```

The trigger (a button that opens the dialog) is inferred from the surrounding Streamlit context. Use template `layout/Dialog.tsx`.

### st.space → Tailwind height utility

`st.space(n)` where n is a numeric value → `<div className="h-{n}" />`. No reusable template is required beyond a trivial `Space.tsx` stub.

Map Streamlit `n` directly to a Tailwind height class (e.g., `n=4` → `h-4`). If `n` does not map cleanly, use `style={{ height: n }}`.

### st.navigation / st.Page → TanStack Router

`st.navigation` defines the application's page tree and compiles to the TanStack Router route configuration in `react-app/src/app/router.tsx`. Each `st.Page` becomes a lazy-loaded route component.

```typescript
import { createRouter, createRoute, createRootRoute, Outlet } from '@tanstack/react-router';
import { lazy } from 'react';

const rootRoute = createRootRoute({ component: () => <Outlet /> });

const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: lazy(() => import('../pages/Home')),
});

export const router = createRouter({
  routeTree: rootRoute.addChildren([homeRoute]),
});
```

Page paths are derived from `st.Page` labels: `"Sales Report"` → `/sales-report`.

### st.page_link → TanStack Router Link

```typescript
import { Link } from '@tanstack/react-router';
<Link to="/analytics">{label}</Link>
```

### st.switch_page → useNavigate

```typescript
import { useNavigate } from '@tanstack/react-router';
const navigate = useNavigate();
// st.switch_page("analytics.py") → navigate({ to: '/analytics' })
```

Page file names are mapped to routes via the same slug transform applied in `st.navigation`.

---

## Output — File Writing

Write component files to `react-app/src/widgets/` for all layout elements except navigation artifacts.

Navigation artifacts write to `react-app/src/app/router.tsx` (route tree) and `react-app/src/app/AppShell.tsx` (sidebar slot). FSD layer for navigation outputs is `app`, not `widgets`.

File naming convention: use the component name derived from the Streamlit context (e.g., a `st.columns` call wrapping a "filters" section → `FiltersColumns.tsx`). When no semantic name is available, fall back to `Columns.tsx`, `Tabs.tsx`, etc.

One file per logical layout unit. Do not consolidate unrelated layout elements into a single file.

---

## Hook Signal

After writing all layout files, write the signal file:

```
compiler/orchestrator/signals/skill-layout.done
```

Content: JSON with `{ "skill": "skill-layout", "files_written": [...], "timestamp": "..." }`.

The Composer agent waits for all `*.done` signal files before assembling the final app shell.

---

## Gemini Review Trigger

After writing output files, if any of the following conditions are met, emit a review request to `compiler/orchestrator/signals/review-requests.json`:

- A `st.navigation` with more than 5 pages was compiled (route tree complexity).
- A `st.columns` with more than 6 columns was emitted (potential responsive layout issue).
- A `st.sidebar` is present alongside `st.navigation` (dual-nav pattern needs review).

Review request format:
```json
{
  "skill": "skill-layout",
  "reason": "dual-nav pattern: sidebar + navigation both present",
  "files": ["react-app/src/app/router.tsx", "react-app/src/app/AppShell.tsx"]
}
```
