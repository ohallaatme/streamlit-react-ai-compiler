// compiler/registry/templates/data/StaticTable.tsx
// Template for: st.table
// Skill: skill-data
// FSD Layer: widgets
// React Target: TanStack Table (static, no sort, no filter, no virtualization)

import {
  useReactTable,
  getCoreRowModel,
  flexRender,
  type ColumnDef,
} from '@tanstack/react-table';
import { useMemo } from 'react';
import type { StreamlitColumnConfig } from './Dataframe';

export interface StaticTableProps<Row extends Record<string, unknown> = Record<string, unknown>> {
  data: Row[];
  columns?: StreamlitColumnConfig[];
  columnDefs?: ColumnDef<Row>[];
  hideIndex?: boolean;
}

export function StaticTable<Row extends Record<string, unknown>>({
  data,
  columns,
  columnDefs,
  hideIndex = true,
}: StaticTableProps<Row>) {
  // TODO: implement from skill-data.md
  // 1. Build read-only ColumnDef[] from columns (sorting disabled, filtering disabled)
  // 2. No virtualization — st.table is for small static tables
  const resolvedColumnDefs = useMemo<ColumnDef<Row>[]>(
    () => columnDefs ?? [],
    [columnDefs, columns],
  );

  const table = useReactTable({
    data,
    columns: resolvedColumnDefs,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <div className="overflow-x-auto rounded border border-default-200">
      <table className="w-full table-auto">
        <thead className="bg-default-100">
          {table.getHeaderGroups().map((hg) => (
            <tr key={hg.id}>
              {hg.headers.map((h) => (
                <th key={h.id} className="px-3 py-2 text-left text-sm font-medium">
                  {flexRender(h.column.columnDef.header, h.getContext())}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((row) => (
            <tr key={row.id} className="border-t border-default-100">
              {row.getVisibleCells().map((cell) => (
                <td key={cell.id} className="px-3 py-2 text-sm">
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
