// compiler/registry/templates/data/DataEditor.tsx
// Template for: st.data_editor
// Skill: skill-data
// FSD Layer: widgets
// React Target: TanStack Table with editable cells + controlled state

import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  flexRender,
  type ColumnDef,
  type CellContext,
  type RowData,
} from '@tanstack/react-table';
import { useRef, useState, useCallback } from 'react';
import type { StreamlitColumnConfig } from './Dataframe';

declare module '@tanstack/react-table' {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface TableMeta<TData extends RowData> {
    onCellEdit?: (rowIndex: number, columnId: string, value: unknown) => void;
  }
}

export interface DataEditorProps<Row extends Record<string, unknown> = Record<string, unknown>> {
  data: Row[];
  columns: StreamlitColumnConfig[];
  numRowsMode?: 'fixed' | 'dynamic';
  disabled?: string[];
  height?: number;
  onChange?: (rows: Row[]) => void;
}

function EditableCell<Row extends Record<string, unknown>>({
  getValue,
  row,
  column,
  table,
}: CellContext<Row, unknown>) {
  const initial = getValue();
  const [val, setVal] = useState(initial);

  const commit = () => table.options.meta?.onCellEdit?.(row.index, column.id, val);

  // TODO: switch on column meta type (number / bool / datetime / text)
  return (
    <input
      className="w-full bg-transparent outline-none focus:ring-1 focus:ring-primary"
      value={String(val ?? '')}
      onChange={(e) => setVal(e.target.value)}
      onBlur={commit}
    />
  );
}

export function DataEditor<Row extends Record<string, unknown>>({
  data,
  columns,
  numRowsMode = 'fixed',
  disabled = [],
  height = 400,
  onChange,
}: DataEditorProps<Row>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [rows, setRows] = useState<Row[]>(data);

  const handleCellEdit = useCallback(
    (rowIndex: number, columnId: string, value: unknown) => {
      setRows((prev) => {
        const next = prev.map((r, i) =>
          i === rowIndex ? ({ ...r, [columnId]: value } as Row) : r,
        );
        onChange?.(next);
        return next;
      });
    },
    [onChange],
  );

  // TODO: build editable ColumnDef[] from columns config, respecting `disabled` list
  const columnDefs: ColumnDef<Row>[] = [];

  const table = useReactTable({
    data: rows,
    columns: columnDefs,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    meta: { onCellEdit: handleCellEdit },
  });

  return (
    <div
      ref={containerRef}
      style={{ height }}
      className="overflow-auto rounded border border-default-200"
    >
      {/* TODO: render editable table + add-row button when numRowsMode === 'dynamic' */}
    </div>
  );
}

export { EditableCell };
