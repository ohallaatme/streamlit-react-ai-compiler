---
name: skill-data
version: 1.0
model: opus-4-7
elements: [st.dataframe, st.data_editor, st.column_config, st.table, st.metric, st.json]
fsd_layer: widgets
registry_slice: compiler/registry/by-skill/skill-data.json
---

## Purpose

Convert Streamlit data display elements (`st.dataframe`, `st.data_editor`, `st.table`, `st.metric`, `st.json`) into accessible, performant React components in `react-app/src/widgets/`. All tabular elements compile to TanStack Table; large datasets (>100 rows) use TanStack Virtual for windowed rendering. KPI cards compile to a custom MetricCard with Framer Motion count-up animation. JSON viewers compile to react-json-view.

**Critical data flow rule:** Every data element on a page consumes from the page's LCAG micro-cube via `useCrossFilter()` — never via a per-component Snowflake query. The micro-cube is fetched once by `skill-connections` and cross-filtered client-side through DuckDB-WASM.

## Input — Build Plan Section

The Planner produces a `build-plan.json` slice for `skill-data` shaped like:

```json
{
  "skill": "skill-data",
  "components": [
    {
      "id": "users_table_1",
      "element": "st.dataframe",
      "template": "data/Dataframe.tsx",
      "outputPath": "react-app/src/widgets/UsersTable/UsersTable.tsx",
      "props": {
        "dataSource": "lcag.users_cube",
        "columns": [
          { "name": "user_id", "type": "number", "label": "User" },
          { "name": "signup_date", "type": "datetime" },
          { "name": "is_active", "type": "bool" },
          { "name": "profile_url", "type": "url" }
        ],
        "rowCount": 14820,
        "height": 480,
        "hideIndex": true,
        "useContainerWidth": true
      }
    }
  ],
  "sharedContext": {
    "tanstack_table": "ColumnDef<TData,TValue> array from Streamlit column names + types",
    "virtual": "useVirtualizer from @tanstack/react-virtual for rows > 100",
    "editing": "st.data_editor → cell editing via controlled state + onCellEdit callback",
    "duckdb_note": "All charts on page consume from same MicroCube via useCrossFilter()"
  }
}
```

## Conversion Patterns

### 1. st.dataframe → TanStack Table (read-only, virtualized)

Build `ColumnDef<Row>[]` from the Streamlit column config. Wire `getSortedRowModel`, `getFilteredRowModel`, and `useVirtualizer` when `rowCount > 100`.

```typescript
import {
  useReactTable, getCoreRowModel, getSortedRowModel,
  getFilteredRowModel, flexRender, type ColumnDef,
} from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useRef, useMemo } from 'react';

type StreamlitColType = 'text' | 'number' | 'bool' | 'datetime' | 'date' | 'url' | 'image';

interface StreamlitColumnConfig {
  name: string;
  type: StreamlitColType;
  label?: string;
  width?: number;
  format?: string;
}

function buildColumnDefs<Row extends Record<string, unknown>>(
  cols: StreamlitColumnConfig[],
): ColumnDef<Row>[] {
  return cols.map(col => ({
    accessorKey: col.name,
    header: col.label ?? col.name,
    size: col.width,
    cell: ({ getValue }) => {
      const v = getValue();
      switch (col.type) {
        case 'number':   return <span className="tabular-nums">{Number(v).toLocaleString()}</span>;
        case 'bool':     return <input type="checkbox" checked={!!v} readOnly />;
        case 'datetime': return <span>{new Date(v as string).toLocaleString()}</span>;
        case 'date':     return <span>{new Date(v as string).toLocaleDateString()}</span>;
        case 'url':      return <a className="text-blue-600 underline" href={String(v)}>{String(v)}</a>;
        case 'image':    return <img src={String(v)} alt="" className="h-8 w-8 rounded" />;
        default:         return <span>{String(v ?? '')}</span>;
      }
    },
    enableSorting: col.type !== 'bool',
    enableColumnFilter: true,
  }));
}

export function UsersTable({ rows, columns, height = 400 }: { rows: Row[]; columns: StreamlitColumnConfig[]; height?: number }) {
  const columnDefs = useMemo(() => buildColumnDefs<Row>(columns), [columns]);
  const containerRef = useRef<HTMLDivElement>(null);

  const table = useReactTable({
    data: rows,
    columns: columnDefs,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  const virtualizer = useVirtualizer({
    count: table.getRowModel().rows.length,
    getScrollElement: () => containerRef.current,
    estimateSize: () => 40,
    overscan: 10,
    enabled: rows.length > 100,
  });

  return (
    <div ref={containerRef} style={{ height }} className="overflow-auto rounded border border-default-200">
      <table className="w-full table-auto">
        <thead className="sticky top-0 bg-default-100">{/* render headers via flexRender */}</thead>
        <tbody style={{ height: virtualizer.getTotalSize() }}>
          {virtualizer.getVirtualItems().map(vRow => {
            const row = table.getRowModel().rows[vRow.index];
            return (
              <tr key={row.id} style={{ transform: `translateY(${vRow.start}px)` }}>
                {row.getVisibleCells().map(cell => (
                  <td key={cell.id} className="px-3 py-2">{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
```

### 2. st.data_editor → TanStack Table (editable cells)

Wire controlled state for cell edits. `column_config` types map to editor renderers; emit `onCellEdit(rowIndex, columnId, newValue)` for parent forms or mutations.

```typescript
function EditableCell({ getValue, row, column, table }: CellContext<Row, unknown>) {
  const initial = getValue();
  const [val, setVal] = useState(initial);
  const colType = (column.columnDef.meta as { type: StreamlitColType })?.type;

  const commit = () => table.options.meta?.onCellEdit?.(row.index, column.id, val);

  if (colType === 'bool') {
    return <input type="checkbox" checked={!!val} onChange={e => { setVal(e.target.checked); commit(); }} />;
  }
  if (colType === 'number') {
    return <input type="number" value={val as number} onChange={e => setVal(Number(e.target.value))} onBlur={commit} className="w-full bg-transparent" />;
  }
  return <input value={String(val ?? '')} onChange={e => setVal(e.target.value)} onBlur={commit} className="w-full bg-transparent" />;
}
```

### 3. st.column_config → compiler-only ColumnDef options

`st.column_config.NumberColumn(format="$%.2f")` and friends are compile-time only — they expand into `ColumnDef.meta` and `cell` renderer config. No template is emitted; the converter inlines the config into the parent table's `buildColumnDefs` call.

### 4. st.table → TanStack Table (static)

Same as `st.dataframe` but with `enableSorting: false` and `enableColumnFilter: false`. No virtualization (static tables are small by Streamlit convention).

### 5. st.metric → KPI card + Framer Motion count-up

```typescript
import { motion, useMotionValue, useTransform, animate } from 'framer-motion';
import { ArrowUpIcon, ArrowDownIcon } from '@heroicons/react/24/solid';

interface MetricCardProps {
  label: string;
  value: string | number;
  delta?: string | number;
  deltaColor?: 'normal' | 'inverse' | 'off';
  helpText?: string;
}

export function MetricCard({ label, value, delta, deltaColor = 'normal', helpText }: MetricCardProps) {
  const count = useMotionValue(0);
  const rounded = useTransform(count, v => (typeof value === 'number' ? Math.round(v).toLocaleString() : value));

  useEffect(() => {
    if (typeof value === 'number') {
      const controls = animate(count, value, { duration: 0.8, ease: 'easeOut' });
      return () => controls.stop();
    }
  }, [value]);

  const isPositive = typeof delta === 'number' ? delta >= 0 : String(delta ?? '').startsWith('+');
  const arrow = isPositive ? <ArrowUpIcon className="h-4 w-4" /> : <ArrowDownIcon className="h-4 w-4" />;
  const deltaClass =
    deltaColor === 'off' ? 'text-default-500' :
    deltaColor === 'inverse' ? (isPositive ? 'text-danger' : 'text-success') :
    (isPositive ? 'text-success' : 'text-danger');

  return (
    <div className="rounded-xl bg-content1 p-4 shadow-sm" title={helpText}>
      <div className="text-sm text-default-500">{label}</div>
      <motion.div className="text-3xl font-semibold tabular-nums">{rounded}</motion.div>
      {delta != null && <div className={`mt-1 flex items-center gap-1 text-sm ${deltaClass}`}>{arrow}{delta}</div>}
    </div>
  );
}
```

### 6. st.json → react-json-view (collapsible tree)

```typescript
import ReactJson from 'react-json-view';

interface JsonViewProps {
  src: unknown;
  expanded?: boolean | number;
  theme?: 'rjv-default' | 'monokai';
}

export function JsonView({ src, expanded = 1, theme = 'rjv-default' }: JsonViewProps) {
  return (
    <ReactJson
      src={src as object}
      collapsed={expanded === true ? false : expanded === false ? true : expanded}
      theme={theme}
      displayDataTypes={false}
      enableClipboard
    />
  );
}
```

### LCAG / DuckDB integration

When the Planner annotates a component with `dataSource: "lcag.<cube_name>"`, the converter must:

1. Import `useCrossFilter` from `react-app/src/shared/lib/duckdb/useCrossFilter.ts`.
2. Call `const rows = useCrossFilter('<cube_name>', sliceSpec)` — never call `useQuery` directly.
3. Do **not** emit a TanStack Query hook for this component; that hook is owned by `skill-connections` at the page level.

## Output — File Writing

For each component in the build-plan slice:

1. Read the template at `compiler/registry/templates/{template}`.
2. Substitute interface name, prop defaults, column config, and LCAG bindings.
3. Write to `outputPath` under `react-app/src/widgets/<ComponentName>/<ComponentName>.tsx`.
4. Write a co-located `index.ts` barrel and `<ComponentName>.types.ts` when the props interface is shared with siblings.
5. Append the component to the parent page's import list in `compiler/orchestrator/build-plan.json.composer_inputs`.

Never write to `react-app/src/pages/` — page wiring is owned by the Composer (Phase 4).

## Hook Signal

Emit a single newline-delimited JSON record to `compiler/orchestrator/.signals/skill-data.jsonl` after each component completes:

```json
{"skill":"skill-data","component":"users_table_1","status":"ok","outputPath":"react-app/src/widgets/UsersTable/UsersTable.tsx","rowCount":14820,"virtualized":true,"ts":"2026-05-18T10:22:14Z"}
```

The Orchestrator's PostToolUse watcher tails this file to update progress and trigger the Composer once all `skill-data` components report `status:"ok"`.

## Gemini Review Trigger

Request a Gemini secondary review when **any** of the following hold:

- `rowCount > 50000` (virtualization correctness becomes safety-critical).
- `st.data_editor` is present (mutation semantics and optimistic updates need a second pair of eyes).
- A column config uses a custom `format` string the converter could not parse deterministically.
- The component imports from outside `shared/` or `entities/` (possible FSD layer violation).

Gemini review payload: the generated component file + the build-plan slice + the relevant column config. Block Phase 4 (Compose) until Gemini returns `approved: true` for flagged components.
