// Template for: st.cache_resource
// Skill: skill-state
// FSD Layer: shared (react-app/src/shared/lib/)
// React Target: Module-level singleton OR Zustand non-serializable store
// Choose Pattern A (singleton) for connection/client objects.
// Choose Pattern B (Zustand) when the resource needs reactive access across components.

// =============================================================================
// Pattern A — Module-level singleton (most common: DB connections, API clients)
// =============================================================================

// TODO: replace ResourceClient with the actual client class or type.
// Inferred from the @st.cache_resource decorated function's return type.
interface ResourceClient {
  // TODO: populate from Snowflake MCP schema or manual inspection
  [method: string]: unknown;
}

let _resourceInstance: ResourceClient | null = null;

/**
 * getResourceClient — returns the singleton, creating it on first call.
 * Mirrors the behaviour of @st.cache_resource: initialised once, reused on
 * all subsequent calls within the same process lifetime.
 *
 * TODO: replace with actual client initialisation logic extracted from the
 * decorated function body. Configuration values come from import.meta.env.
 */
export function getResourceClient(): ResourceClient {
  if (!_resourceInstance) {
    _resourceInstance = {
      // TODO: new ActualClient({ ...config from import.meta.env })
    };
  }
  return _resourceInstance;
}

// =============================================================================
// Pattern B — Zustand non-serializable store (when reactive access is needed)
// Use this when components need to subscribe to resource state changes.
// =============================================================================

// import { create } from 'zustand';
//
// interface ResourceStore {
//   client: ResourceClient | null;
//   isReady: boolean;
//   initialise: () => void;
// }
//
// export const useResourceStore = create<ResourceStore>()((set) => ({
//   client: null,
//   isReady: false,
//   initialise: () => {
//     const client = new ResourceClient({ /* config */ });
//     set({ client, isReady: true });
//   },
// }));
