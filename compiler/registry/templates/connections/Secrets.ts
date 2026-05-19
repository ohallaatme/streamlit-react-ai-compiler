// compiler/registry/templates/connections/Secrets.ts
// Template for: st.secrets
// Skill: skill-connections
// FSD Layer: shared/config
// React Target: import.meta.env.VITE_* environment variables
//
// Streamlit's st.secrets["section"]["key"] maps to Vite's import.meta.env.VITE_SECTION_KEY.
// The compiler walks every st.secrets[...] reference in streamlit/*.py and:
//   1. Flattens the nested key path to UPPER_SNAKE_CASE prefixed with VITE_.
//   2. Adds the resulting key to ImportMetaEnv augmentation below.
//   3. Appends the key to `.env.example` at the repo root with an empty value.
//   4. Replaces every st.secrets["a"]["b"] in source with `secrets.VITE_A_B`.
//
// Security note: VITE_* variables are baked into the client bundle at build time
// and are visible to anyone running the SPA. Never put server-side secrets here —
// those belong in the Snowpark Container Services backend, not in VITE_* vars.

/// <reference types="vite/client" />

interface ViteEnvAugmented {
  // ---- Snowflake connection (always emitted) ----------------------------
  readonly VITE_SNOWFLAKE_ACCOUNT: string;
  readonly VITE_SNOWFLAKE_WAREHOUSE: string;
  readonly VITE_SNOWFLAKE_DATABASE: string;
  readonly VITE_SNOWFLAKE_SCHEMA: string;
  readonly VITE_SNOWFLAKE_ROLE: string;
  readonly VITE_SNOWFLAKE_CLIENT_ID: string;

  // ---- Auto-generated from st.secrets references ------------------------
  // The compiler appends one `readonly VITE_<FLATTENED_KEY>: string;` line
  // here per distinct st.secrets path discovered in the Streamlit source.
  // Example:
  //   st.secrets["api"]["key"]        → readonly VITE_API_KEY: string;
  //   st.secrets["stripe"]["pk"]      → readonly VITE_STRIPE_PK: string;
  readonly [key: `VITE_${string}`]: string | undefined;
}

declare global {
  interface ImportMetaEnv extends ViteEnvAugmented {}
  interface ImportMeta {
    readonly env: ImportMetaEnv;
  }
}

/**
 * Typed accessor for VITE_* environment variables.
 * Generated code uses this instead of `import.meta.env` directly so the
 * compiler can statically verify that every referenced key exists.
 */
export const secrets = import.meta.env as ImportMetaEnv;

/**
 * Runtime guard: throw if a required env var is missing at app boot.
 * The compiler emits a `validateSecrets()` call in `src/app/main.tsx` listing
 * every key it determined to be required.
 */
export function requireSecret<K extends keyof ImportMetaEnv>(key: K): string {
  const value = secrets[key];
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`Missing required environment variable: ${String(key)}`);
  }
  return value;
}

/**
 * Optional accessor — returns undefined when the key is not set.
 * Use this for genuinely optional configuration.
 */
export function optionalSecret<K extends keyof ImportMetaEnv>(key: K): string | undefined {
  const value = secrets[key];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}
