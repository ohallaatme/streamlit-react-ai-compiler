// compiler/registry/templates/data/Dataframe.tsx
// Template for: st.dataframe
// Skill: skill-data
// FSD Layer: widgets
// React Target: TanStack Table + TanStack Virtual (read-only)

import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
  type ColumnFiltersState,
} from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useRef, useMemo, useState } from 'react';

export type StreamlitColType =
  | 'text'
  | 'number'
  | 'bool'
  | 'datetime'
  | 'date'
  | 'url'
  | 'image';

export interface StreamlitColumnConfig {
  name: string;
  type: StreamlitColType;
  label?: string;
  width?: number;
  format?: string;
}

export interface DataframeProps<Row extends Record<string, unknown> = Record<string, unknown>> {
  data: Row[];
  columns?: StreamlitColumnConfig[];
  columnDefs?: ColumnDef<Row>[];
  height?: number;
  useContainerWidth?: boolean;
  hideIndex?: boolean;
  columnOrder?: string[];
}

export function Dataframe<Row extends Record<string, unknown>>({
  data,
  columns,
  columnDefs,
  height = 400,
  useContainerWidth = true,
  hideIndex = true,
}: DataframeProps<Row>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [sorting, setSorting] = useState<SortingState>([]);
  const [filters, setFilters] = useState<ColumnFiltersState>([]);

  // TODO: implement from skill-data.md
  // 1. If columnDefs not provided, build from `columns` via buildColumnDefs()
  // 2. Auto-infer column types from data[0] when neither is provided
  // 3. Use useVirtualizer when data.length > 100
  // 4. Sticky header + Tailwind table-auto + zebra rows
  const resolvedColumnDefs = useMemo<ColumnDef<Row>[]>(
    () => columnDefs ?? [],
    [columnDefs, columns],
  );

  const table = useReactTable({
    data,
    columns: resolvedColumnDefs,
    state: { sorting, columnFilters: filters },
    onSortingChange: setSorting,
    onColumnFiltersChange: setFilters,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  const virtualizer = useVirtualizer({
    count: table.getRowModel().rows.length,
    getScrollElement: () => containerRef.current,
    estimateSize: () => 40,
    overscan: 10,
    enabled: data.length > 100,
  });

  return (
    <div
      ref={containerRef}
      style={{ height, width: useContainerWidth ? '100%' : 'auto' }}
      className="overflow-auto rounded border border-default-200"
    >
      {/* TODO: render <table> with flexRender for headers + virtualized rows */}
    </div>
  );
}
