// compiler/registry/templates/connections/SnowflakeQuery.ts
// Template for: st.connection
// Skill: skill-connections
// FSD Layer: shared/api
// React Target: TanStack Query hook + Snowflake MCP typed API client
//
// Generation rules:
//   1. Run Snowflake MCP `snowflake_describe_table(tableName)` BEFORE emitting the
//      `RowType` interface. Replace the placeholder shape with concrete columns.
//   2. Only emit this hook for an LCAG query approved by skill-data-model
//      (data-model-assessment.json → pages[].feasibility !== 'fail').
//   3. `queryKey` MUST be unique per page; collisions are rejected by skill-connections.
//   4. Do not parameterize per-chart filters here — those are applied client-side
//      via shared/lib/useCrossFilter against the in-memory micro-cube.

import { useQuery, type UseQueryResult } from '@tanstack/react-query';

// ---------------------------------------------------------------------------
// Auto-generated from Snowflake MCP: snowflake_describe_table('<TABLE_NAME>')
// Snowflake column names are UPPER_SNAKE_CASE; this interface uses camelCase
// with @sfColumn JSDoc tags preserving the original key for response mapping.
// ---------------------------------------------------------------------------
export interface RowType {
  /** @sfColumn <COLUMN_NAME> */
  [key: string]: unknown;
}

export interface SnowflakeQueryOptions {
  /** Fully-qualified SQL string (LCAG query). */
  sql: string;
  /** Stable TanStack Query key. Must be unique per page. */
  queryKey: ReadonlyArray<string | number | boolean | null | undefined>;
  /** Cache freshness window. Defaults to 5 minutes (LCAG refresh cadence). */
  staleTime?: number;
  /** Garbage-collection time after last subscriber. Defaults to 30 minutes. */
  gcTime?: number;
  /** Optional positional bindings for parameterized SQL. */
  bindings?: ReadonlyArray<string | number | boolean | null>;
  /** Disable the query (e.g. while unauthenticated). */
  enabled?: boolean;
}

/**
 * Low-level Snowflake fetch. Generated hooks call this internally.
 * The compiler emits the real implementation to shared/api/snowflakeClient.ts.
 */
async function snowflakeQuery<T>(
  sql: string,
  bindings?: ReadonlyArray<unknown>,
): Promise<T[]> {
  const response = await fetch('/api/snowflake/query', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sql, bindings }),
  });
  if (!response.ok) {
    throw new Error(`Snowflake query failed: ${response.status} ${response.statusText}`);
  }
  const json = (await response.json()) as { rows: T[] };
  return json.rows;
}

/**
 * Generic TanStack Query hook for a Snowflake LCAG query.
 * In real compiler output, this is specialized per page (e.g. `useSalesMicroCube`)
 * and the generic `RowType` is replaced with a concrete interface.
 */
export function useSnowflakeQuery<T = RowType>(
  options: SnowflakeQueryOptions,
): UseQueryResult<T[], Error> {
  return useQuery<T[], Error>({
    queryKey: options.queryKey,
    queryFn: () => snowflakeQuery<T>(options.sql, options.bindings),
    staleTime: options.staleTime ?? 5 * 60 * 1000,
    gcTime: options.gcTime ?? 30 * 60 * 1000,
    enabled: options.enabled ?? true,
  });
}
