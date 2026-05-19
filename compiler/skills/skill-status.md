---
name: skill-status
version: 1.0
model: sonnet-4-6
elements: [st.progress, st.spinner, st.toast, st.success, st.info, st.warning, st.error, st.exception]
fsd_layer: widgets
registry_slice: compiler/registry/by-skill/skill-status.json
---

## Purpose

Convert all Streamlit status and feedback primitives into React equivalents. Status elements communicate loading state, operation results, and errors to users. The key architectural decision this skill enforces is the **transient vs. persistent** split: one-time notifications use Sonner toasts (auto-dismiss), while status that must remain visible inside a view or form uses NextUI Alert cards. Exceptions always render as persistent formatted error cards with React Error Boundary integration.

---

## Input — Build Plan Section

The Planner emits a `build-plan.json` section keyed by skill. The status slice contains:

```jsonc
{
  "skill": "skill-status",
  "fsd_layer": "widgets",
  "elements": [
    {
      "streamlit_call": "st.success('Data saved successfully')",
      "element": "st.success",
      "props": {
        "message": "Data saved successfully",
        "context": "top_level",
        "inside_form": false
      },
      "output_file": "react-app/src/widgets/SaveSuccess.tsx"
    },
    {
      "streamlit_call": "st.progress(progress_val)",
      "element": "st.progress",
      "props": { "value_var": "progress_val", "text": null },
      "output_file": "react-app/src/widgets/UploadProgress.tsx"
    },
    {
      "streamlit_call": "st.exception(e)",
      "element": "st.exception",
      "props": { "var": "e" },
      "output_file": "react-app/src/widgets/AppException.tsx"
    }
  ]
}
```

The `inside_form` and `context` fields are set by the Planner based on whether the status element appears inside an `st.form` block or at the top level of a page.

Read `compiler/registry/by-skill/skill-status.json` for the full template → output mapping.

---

## Conversion Patterns

### Transient vs. Persistent — Core Decision Rule

This is the most important decision in this skill. Apply it consistently:

| Condition | Target |
|---|---|
| `st.success/info/warning/error` at **top level** of page (one-time feedback) | Sonner `toast.*()` |
| `st.success/info/warning/error` **inside `st.form`** | NextUI `<Alert>` (persistent) |
| `st.success/info/warning/error` called **inside a loop or conditional** that rerenders | NextUI `<Alert>` (persistent) |
| `st.exception` | Always NextUI Alert + Error Boundary card (persistent) |
| `st.spinner` | NextUI `<Spinner>` (always inline/persistent while loading) |
| `st.progress` | NextUI `<Progress>` (always inline/persistent) |
| `st.toast` (explicit) | Sonner `toast()` (transient, always) |

### st.progress → NextUI Progress

```typescript
import { Progress } from '@nextui-org/react';

// st.progress(value, text='Loading...')
// value: 0–100 in Streamlit → 0–100 in NextUI (same scale)
<Progress
  value={value}
  label={text}
  showValueLabel={!!text}
  className="max-w-md"
  color="primary"
/>
```

When `value` is a reactive variable (updated by a loop in Streamlit), the compiler generates a TanStack Query polling hook or a Zustand slice that increments the value. The `Progress` component subscribes to that store/query.

Use template `status/Progress.tsx`.

### st.spinner → NextUI Spinner

```typescript
import { Spinner } from '@nextui-org/react';

// st.spinner('Processing...')
// Wraps children with a loading overlay pattern
function SpinnerWrapper({ label, isLoading, children }) {
  if (!isLoading) return <>{children}</>;
  return (
    <div className="relative">
      <div className="opacity-30 pointer-events-none">{children}</div>
      <div className="absolute inset-0 flex items-center justify-center">
        <Spinner label={label} color="primary" />
      </div>
    </div>
  );
}
```

The `isLoading` prop is wired to the TanStack Query `isFetching` flag for the relevant query, or to a Zustand loading flag when no query is involved.

Use template `status/Spinner.tsx`.

### st.toast → Sonner toast()

```typescript
import { toast } from 'sonner';

// st.toast('Hello', icon='🎉')
// Called imperatively on an event (e.g., button click, form submit)
toast('Hello', { icon: '🎉' });
```

`st.toast` in Streamlit is always transient. Generate it as an imperative call inside an event handler, never as JSX. The `<Toaster />` provider must be present in `react-app/src/app/providers.tsx` — the Composer agent handles that.

Use template `status/Toast.tsx` (exports the helper function, not a component).

### st.success → Sonner or NextUI Alert

**Top-level / transient:**
```typescript
import { toast } from 'sonner';
toast.success(message);
```

**Inside form / persistent:**
```typescript
import { Alert } from '@nextui-org/react';
<Alert color="success" title={message} variant="flat" />
```

Use template `status/Success.tsx`. The template includes both patterns, gated on the `persistent` prop.

### st.info → Sonner or NextUI Alert

**Top-level / transient:**
```typescript
toast.info(message);
```

**Persistent:**
```typescript
<Alert color="primary" title={message} variant="flat" />
```

Use template `status/Info.tsx`.

### st.warning → Sonner or NextUI Alert

**Top-level / transient:**
```typescript
toast.warning(message);
```

**Persistent:**
```typescript
<Alert color="warning" title={message} variant="flat" />
```

Use template `status/Warning.tsx`.

### st.error → Sonner or NextUI Alert

**Top-level / transient:**
```typescript
toast.error(message);
```

**Persistent:**
```typescript
<Alert color="danger" title={message} variant="flat" />
```

Use template `status/Error.tsx`.

### st.exception → Formatted error card + React Error Boundary

`st.exception` always produces a persistent error display. It wraps the exception in a formatted card showing the exception type, message, and collapsible traceback. It is always paired with a React Error Boundary so that unhandled runtime errors in child components are caught.

```typescript
import { Card, CardBody, Accordion, AccordionItem } from '@nextui-org/react';

// ExceptionCard — renders a caught error
function ExceptionCard({ error }: { error: Error }) {
  return (
    <Card className="border-danger-200 bg-danger-50">
      <CardBody>
        <p className="font-mono font-bold text-danger text-sm">
          {error.name}: {error.message}
        </p>
        <Accordion>
          <AccordionItem title="Traceback" key="traceback">
            <pre className="font-mono text-xs whitespace-pre-wrap text-default-600">
              {error.stack}
            </pre>
          </AccordionItem>
        </Accordion>
      </CardBody>
    </Card>
  );
}

// Paired Error Boundary
class ExceptionBoundary extends React.Component<...> {
  // standard componentDidCatch pattern → renders ExceptionCard on error
}
```

Use template `status/Exception.tsx`. Every `st.exception` call site also gets an `ExceptionBoundary` wrapper in the parent component.

---

## Shared Context — Framer Motion Particles

For high-impact success states (e.g., a final submission confirmation), the skill may optionally emit a Framer Motion confetti/particle effect alongside the Sonner toast. This is gated on a `celebrate: true` prop in the build plan — the Analyzer sets it when the Streamlit source contains a `st.balloons()` or `st.snow()` call adjacent to the success.

```typescript
import { motion } from 'framer-motion';
// Particle burst on mount, auto-exits after 2s
```

---

## Output — File Writing

Write all status components to `react-app/src/widgets/`. These are presentational components; they receive their state (loading flags, error objects, message strings) via props or from Zustand/TanStack Query selectors.

Do not co-locate imperative Sonner `toast.*()` calls with component JSX. Imperative calls belong inside event handlers in the parent feature or widget.

Naming convention: derive from context (e.g., `st.success` after a "save" action → `SaveSuccess.tsx`). Fall back to generic name when context is absent.

---

## Hook Signal

After writing all status files, write:

```
compiler/orchestrator/signals/skill-status.done
```

Content: `{ "skill": "skill-status", "files_written": [...], "timestamp": "...", "toaster_required": true }`

Set `toaster_required: true` when any Sonner toast is emitted — the Composer agent reads this flag to add `<Toaster />` to `providers.tsx`.

---

## Gemini Review Trigger

Emit a review request to `compiler/orchestrator/signals/review-requests.json` when:

- `st.exception` is present without a surrounding `try/except` in the Streamlit source (boundary placement ambiguous).
- A `st.success/error/warning/info` call appears both inside and outside a form on the same page (mixed persistent/transient pattern).
- `st.spinner` wraps a block that contains a `st.progress` (double loading indicator).

Review request format:
```json
{
  "skill": "skill-status",
  "reason": "mixed persistent/transient status pattern on same page",
  "files": ["react-app/src/widgets/FormStatus.tsx"]
}
```
