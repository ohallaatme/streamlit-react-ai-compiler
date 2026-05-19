// compiler/registry/templates/connections/SQLConnection.ts
// Template for: st.connections.SQLConnection
// Skill: skill-connections
// FSD Layer: shared/api
// React Target: Generic SQL API typed fetch client
//
// Mirrors SnowflakeConnection.ts but targets a generic /api/sql/query endpoint.
// Used when Streamlit code instantiates st.connections.SQLConnection() against
// Postgres, MySQL, SQLite or other non-Snowflake databases. The Snowpark
// Container Services backend is responsible for routing to the correct DB
// based on the connection name.

import { useAuthStore } from '@/shared/store/authStore';
import { secrets } from '@/shared/config/secrets';

export type SQLDialect = 'postgres' | 'mysql' | 'sqlite' | 'mssql' | 'duckdb' | 'other';

export interface SQLConnectionConfig {
  /** Logical connection name as declared in Streamlit (e.g. "analytics_pg"). */
  name: string;
  /** SQL dialect for parameter binding and identifier quoting. */
  dialect: SQLDialect;
  /** Default schema, if any. */
  schema?: string;
}

export interface SQLQueryRequest {
  sql: string;
  bindings?: ReadonlyArray<unknown>;
}

export interface SQLQueryResponse<T> {
  rows: T[];
  rowCount: number;
  executionTimeMs: number;
}

export const defaultSQLConnection: SQLConnectionConfig = {
  name: secrets.VITE_SQL_CONNECTION_NAME ?? 'default',
  dialect: (secrets.VITE_SQL_DIALECT as SQLDialect) ?? 'postgres',
  schema: secrets.VITE_SQL_SCHEMA,
};

/**
 * Execute a SQL statement against a non-Snowflake connection.
 * Routing to the actual DB is handled by the SPCS backend based on `name`.
 */
export async function sqlQuery<T>(
  request: SQLQueryRequest,
  config: SQLConnectionConfig = defaultSQLConnection,
): Promise<SQLQueryResponse<T>> {
  const token = useAuthStore.getState().token;

  const response = await fetch('/api/sql/query', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      'X-SQL-Connection': config.name,
      'X-SQL-Dialect': config.dialect,
    },
    body: JSON.stringify({
      sql: request.sql,
      bindings: request.bindings ?? [],
      schema: config.schema,
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => response.statusText);
    throw new Error(`SQL query failed (${response.status}): ${errText}`);
  }

  return (await response.json()) as SQLQueryResponse<T>;
}

export async function sqlRows<T>(sql: string, bindings?: ReadonlyArray<unknown>): Promise<T[]> {
  const result = await sqlQuery<T>({ sql, bindings });
  return result.rows;
}
