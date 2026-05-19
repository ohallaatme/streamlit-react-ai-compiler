---
name: skill-connections
version: 1.0
model: opus-4-7
elements: [st.login, st.logout, st.user, st.connection, st.connections.SnowflakeConnection, st.connections.SQLConnection, st.secrets]
fsd_layer: shared
registry_slice: compiler/registry/by-skill/skill-connections.json
---

## Purpose

Convert all Streamlit data connection, authentication, and secrets primitives into a coherent React data layer: Snowflake-typed TanStack Query hooks, a Zustand auth slice, and `import.meta.env` based configuration. This skill is the sole producer of Snowflake-bound TanStack Query hooks — and it must only generate hooks for LCAG queries approved by `skill-data-model` (Phase 0). Per-chart, per-component Snowflake queries are forbidden.

This skill writes into the FSD `shared/` layer:
- `shared/api/` — query hooks, low-level fetch clients
- `shared/store/` — Zustand auth slice
- `shared/config/` — env var typing
- `shared/auth/` — login/logout/user UI components

---

## Input — Build Plan Section

This skill consumes the `skill-connections` section of `build-plan.json` plus the page-level entries from `data-model-assessment.json`. The relevant slice has shape:

```json
{
  "skill": "skill-connections",
  "registrySlice": "compiler/registry/by-skill/skill-connections.json",
  "lcagQueries": [
    {
      "page": "pages/sales.tsx",
      "hookName": "useSalesMicroCube",
      "factTable": "SALES_FACT",
      "lcagSQL": "SELECT date, region, product_id, SUM(amount) AS amount FROM SALES_FACT GROUP BY 1,2,3",
      "approvedBy": "skill-data-model",
      "feasibility": "pass"
    }
  ],
  "auth": {
    "provider": "snowflake_oauth_pkce",
    "loginRedirect": "/auth/callback",
    "logoutRedirect": "/"
  },
  "secrets": [
    { "streamlitKey": "snowflake.account", "envVar": "VITE_SNOWFLAKE_ACCOUNT" },
    { "streamlitKey": "snowflake.warehouse", "envVar": "VITE_SNOWFLAKE_WAREHOUSE" },
    { "streamlitKey": "api.key", "envVar": "VITE_API_KEY" }
  ],
  "tablesToIntrospect": ["SALES_FACT", "DIM_REGION", "DIM_PRODUCT"]
}
```

Also reads `compiler/orchestrator/data-model-assessment.json`. If `halted=true`, this skill emits nothing.

---

## Conversion Patterns

### 1. Snowflake MCP schema introspection (CRITICAL — run first)

Before generating any TypeScript interface or hook, call the Snowflake MCP tool for every table in `tablesToIntrospect`:

```typescript
// Pseudocode for the agent's MCP loop
for (const table of buildPlan.tablesToIntrospect) {
  const columns = await snowflake_describe_table(table);
  // columns: [{ name: 'DATE', type: 'DATE' }, { name: 'AMOUNT', type: 'NUMBER(18,2)' }, ...]
  const tsInterface = mapToTypeScript(columns);
  emit(`shared/api/types/${table.toLowerCase()}.ts`, tsInterface);
}
```

Snowflake → TypeScript type map:

```typescript
const SNOWFLAKE_TO_TS: Record<string, string> = {
  'VARCHAR': 'string',
  'CHAR': 'string',
  'TEXT': 'string',
  'STRING': 'string',
  'NUMBER': 'number',
  'DECIMAL': 'number',
  'NUMERIC': 'number',
  'INT': 'number',
  'INTEGER': 'number',
  'BIGINT': 'number',
  'SMALLINT': 'number',
  'TINYINT': 'number',
  'FLOAT': 'number',
  'FLOAT4': 'number',
  'FLOAT8': 'number',
  'DOUBLE': 'number',
  'REAL': 'number',
  'BOOLEAN': 'boolean',
  'DATE': 'string',           // ISO date string yyyy-mm-dd
  'TIME': 'string',
  'TIMESTAMP': 'string',
  'TIMESTAMP_NTZ': 'string',
  'TIMESTAMP_LTZ': 'string',
  'TIMESTAMP_TZ': 'string',
  'VARIANT': 'unknown',
  'OBJECT': 'Record<string, unknown>',
  'ARRAY': 'unknown[]',
  'BINARY': 'Uint8Array',
  'GEOGRAPHY': 'GeoJSON.Geometry',
  'GEOMETRY': 'GeoJSON.Geometry',
};
```

Column names from Snowflake are typically `UPPER_SNAKE_CASE`. Convert to `camelCase` in the TS interface but preserve the original key in a JSDoc tag so the runtime can map response rows verbatim.

```typescript
// Generated interface from Snowflake describe of SALES_FACT
export interface SalesRow {
  /** @sfColumn DATE */
  date: string;
  /** @sfColumn REGION */
  region: string;
  /** @sfColumn PRODUCT_ID */
  productId: string;
  /** @sfColumn AMOUNT */
  amount: number;
}
```

### 2. LCAG micro-cube pattern (central to data architecture)

One TanStack Query per page, fetching at the Lowest Common Aggregation Grain. All charts and tables on that page filter against the in-memory micro-cube via DuckDB-WASM. No per-chart Snowflake queries.

```typescript
// shared/api/queries/useSalesMicroCube.ts — emitted per page
import { useQuery } from '@tanstack/react-query';
import { snowflakeQuery } from '@/shared/api/snowflakeClient';
import type { SalesRow } from '@/shared/api/types/sales_fact';

const SALES_LCAG_SQL = `
  SELECT date, region, product_id, SUM(amount) AS amount
  FROM SALES_FACT
  GROUP BY 1, 2, 3
`;

export function useSalesMicroCube() {
  return useQuery<SalesRow[], Error>({
    queryKey: ['sales-micro-cube'],
    queryFn: () => snowflakeQuery<SalesRow>(SALES_LCAG_SQL),
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });
}
```

```typescript
// shared/lib/useCrossFilter.ts — DuckDB-WASM filtered view of the micro-cube
import { useEffect, useState } from 'react';
import { getDuckDB } from '@/shared/lib/duckdb';
import { useSalesMicroCube } from '@/shared/api/queries/useSalesMicroCube';

export function useCrossFilter<T>(
  source: 'sales' | 'inventory',
  sql: string,
): { data: T[] | undefined; isLoading: boolean } {
  const { data, isLoading } = useSalesMicroCube();
  const [filtered, setFiltered] = useState<T[]>();

  useEffect(() => {
    if (!data) return;
    (async () => {
      const db = await getDuckDB();
      await db.registerTable(source, data);
      const result = await db.query<T>(sql);
      setFiltered(result);
    })();
  }, [data, sql, source]);

  return { data: filtered, isLoading };
}
```

### 3. Snowflake fetch client (low-level)

```typescript
// shared/api/snowflakeClient.ts
export async function snowflakeQuery<T>(sql: string, bindings?: unknown[]): Promise<T[]> {
  const token = useAuthStore.getState().token;
  const res = await fetch('/api/snowflake/query', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ sql, bindings }),
  });
  if (!res.ok) throw new Error(`Snowflake query failed: ${res.status} ${res.statusText}`);
  const json = await res.json();
  return json.rows as T[];
}
```

### 4. Zustand auth slice (for `st.login` / `st.logout` / `st.user`)

```typescript
// shared/store/authStore.ts
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface SnowflakeUser {
  sub: string;
  email: string;
  name: string;
  roles: string[];
}

interface AuthState {
  user: SnowflakeUser | null;
  token: string | null;
  isAuthenticated: boolean;
  login: () => void;
  logout: () => void;
  setUser: (user: SnowflakeUser, token: string) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      token: null,
      isAuthenticated: false,
      login: () => {
        const verifier = crypto.randomUUID() + crypto.randomUUID();
        sessionStorage.setItem('pkce_verifier', verifier);
        const params = new URLSearchParams({
          response_type: 'code',
          client_id: import.meta.env.VITE_SNOWFLAKE_CLIENT_ID,
          redirect_uri: `${window.location.origin}/auth/callback`,
          code_challenge: verifier, // SHA256-base64url in real impl
          code_challenge_method: 'S256',
          scope: 'session:role:any',
        });
        window.location.href = `https://${import.meta.env.VITE_SNOWFLAKE_ACCOUNT}.snowflakecomputing.com/oauth/authorize?${params}`;
      },
      logout: () => {
        set({ user: null, token: null, isAuthenticated: false });
        window.location.href = '/';
      },
      setUser: (user, token) => set({ user, token, isAuthenticated: true }),
    }),
    { name: 'auth-store' },
  ),
);
```

### 5. `st.secrets` → `import.meta.env.VITE_*`

Every `st.secrets["section"]["key"]` reference becomes `import.meta.env.VITE_SECTION_KEY`. The compiler emits a typed accessor and a `.env.example` file.

```typescript
// shared/config/secrets.ts
interface ViteEnv {
  readonly VITE_SNOWFLAKE_ACCOUNT: string;
  readonly VITE_SNOWFLAKE_WAREHOUSE: string;
  readonly VITE_SNOWFLAKE_CLIENT_ID: string;
  readonly VITE_API_KEY: string;
}

export const secrets = import.meta.env as ImportMetaEnv & ViteEnv;
```

```
# .env.example — auto-generated
VITE_SNOWFLAKE_ACCOUNT=
VITE_SNOWFLAKE_WAREHOUSE=
VITE_SNOWFLAKE_CLIENT_ID=
VITE_API_KEY=
```

### 6. Generic SQL connection (`st.connections.SQLConnection`)

Emit a parallel `sqlClient.ts` that calls a generic `/api/sql/query` endpoint. Same TanStack Query wrapping; no Snowflake-specific auth.

---

## Output — File Writing

For each compilation run, this skill writes (paths relative to `react-app/src/`):

| File | Source element(s) | Notes |
|---|---|---|
| `shared/api/types/<table>.ts` | `st.connection` schemas | one per introspected table |
| `shared/api/snowflakeClient.ts` | `st.connections.SnowflakeConnection` | low-level fetch wrapper |
| `shared/api/sqlClient.ts` | `st.connections.SQLConnection` | only if SQL connection used |
| `shared/api/queries/use<Page>MicroCube.ts` | `st.connection` (LCAG only) | one per page approved by skill-data-model |
| `shared/lib/useCrossFilter.ts` | derived | DuckDB-WASM filter helper |
| `shared/lib/duckdb.ts` | derived | DuckDB-WASM singleton |
| `shared/store/authStore.ts` | `st.login`, `st.logout`, `st.user` | Zustand + persist |
| `shared/config/secrets.ts` | `st.secrets` | typed env accessor |
| `shared/auth/LoginButton.tsx` | `st.login` | NextUI button |
| `shared/auth/LogoutButton.tsx` | `st.logout` | NextUI button |
| `shared/auth/UserInfo.tsx` | `st.user` | avatar + name selector |
| `.env.example` | `st.secrets` | generated key list |

Hard rule: do not emit a TanStack Query hook unless `data-model-assessment.json` lists it under `pages[].lcagQuery` with feasibility `pass` or `warn`. `fail` short-circuits the pipeline.

---

## Hook Signal

On completion, append to `compiler/orchestrator/skill-output-log.jsonl`:

```json
{
  "skill": "skill-connections",
  "status": "ok",
  "filesWritten": 12,
  "lcagHooksGenerated": 3,
  "secretsKeys": ["VITE_SNOWFLAKE_ACCOUNT", "VITE_SNOWFLAKE_WAREHOUSE", "VITE_API_KEY"],
  "tablesIntrospected": ["SALES_FACT", "DIM_REGION", "DIM_PRODUCT"]
}
```

If `data-model-assessment.json.halted === true`, write:

```json
{ "skill": "skill-connections", "status": "skipped", "reason": "data_model_halt" }
```

---

## Gemini Review Trigger

Call `gemini_review` when:
1. A generated LCAG hook references a table not present in the Snowflake MCP describe output (likely a typo or missing grant).
2. Any `st.secrets` key cannot be mapped to a `VITE_*` env var (e.g. dynamic key lookup `st.secrets[var]`).
3. OAuth PKCE flow detects a non-standard Snowflake account region or a custom IdP not in the supported provider list.
4. More than one page would share the same micro-cube name — naming collision risk.
5. Total generated LCAG payload across all pages exceeds 500 MB combined.
