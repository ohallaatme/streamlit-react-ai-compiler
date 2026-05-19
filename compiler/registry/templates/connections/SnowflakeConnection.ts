// compiler/registry/templates/connections/SnowflakeConnection.ts
// Template for: st.connections.SnowflakeConnection
// Skill: skill-connections
// FSD Layer: shared/api
// React Target: Snowflake REST API typed fetch client (schema introspected via MCP)
//
// This is the low-level transport layer. Every generated LCAG hook in
// shared/api/queries/* calls into this client. It is NOT a hook — it is a
// stateless async function plus a small connection-config object.
//
// Generation rules:
//   1. Read st.connections.SnowflakeConnection(name=...) from the Streamlit source.
//   2. Map the named connection's secrets to VITE_* env vars (see Secrets.ts).
//   3. Emit one client per named connection if the Streamlit app uses multiple;
//      otherwise emit a single default `snowflakeQuery`.
//   4. Auth header is sourced from the Zustand auth store at call time.

import { useAuthStore } from '@/shared/store/authStore';
import { secrets } from '@/shared/config/secrets';

export interface SnowflakeConnectionConfig {
  /** Snowflake account locator, e.g. `xy12345.us-east-1`. */
  account: string;
  /** Default warehouse for queries. */
  warehouse: string;
  /** Default database. */
  database?: string;
  /** Default schema. */
  schema?: string;
  /** Default role. */
  role?: string;
}

export interface SnowflakeQueryRequest {
  sql: string;
  bindings?: ReadonlyArray<unknown>;
  warehouse?: string;
  database?: string;
  schema?: string;
  role?: string;
}

export interface SnowflakeQueryResponse<T> {
  rows: T[];
  rowCount: number;
  /** Query ID returned by Snowflake for tracing. */
  queryId: string;
  /** Server-side execution time in milliseconds. */
  executionTimeMs: number;
}

export const defaultConnection: SnowflakeConnectionConfig = {
  account: secrets.VITE_SNOWFLAKE_ACCOUNT,
  warehouse: secrets.VITE_SNOWFLAKE_WAREHOUSE,
  database: secrets.VITE_SNOWFLAKE_DATABASE,
  schema: secrets.VITE_SNOWFLAKE_SCHEMA,
  role: secrets.VITE_SNOWFLAKE_ROLE,
};

/**
 * Execute a SQL statement against the configured Snowflake account.
 *
 * The fetch target `/api/snowflake/query` is expected to be served by the
 * Snowpark Container Services backend that proxies the request to the
 * Snowflake SQL API using the bearer token attached here.
 */
export async function snowflakeQuery<T>(
  request: SnowflakeQueryRequest,
  config: SnowflakeConnectionConfig = defaultConnection,
): Promise<SnowflakeQueryResponse<T>> {
  const token = useAuthStore.getState().token;
  if (!token) {
    throw new Error('snowflakeQuery: not authenticated. Call useAuthStore.login() first.');
  }

  const response = await fetch('/api/snowflake/query', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'X-Snowflake-Account': config.account,
    },
    body: JSON.stringify({
      sql: request.sql,
      bindings: request.bindings ?? [],
      warehouse: request.warehouse ?? config.warehouse,
      database: request.database ?? config.database,
      schema: request.schema ?? config.schema,
      role: request.role ?? config.role,
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => response.statusText);
    throw new Error(`Snowflake query failed (${response.status}): ${errText}`);
  }

  return (await response.json()) as SnowflakeQueryResponse<T>;
}

/**
 * Convenience: returns rows only. Used by generated TanStack Query hooks
 * where execution metadata is not needed in component code.
 */
export async function snowflakeRows<T>(sql: string, bindings?: ReadonlyArray<unknown>): Promise<T[]> {
  const result = await snowflakeQuery<T>({ sql, bindings });
  return result.rows;
}
