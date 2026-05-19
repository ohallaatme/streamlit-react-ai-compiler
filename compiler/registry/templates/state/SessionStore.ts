// Template for: st.session_state
// Skill: skill-state
// FSD Layer: shared (react-app/src/shared/lib/)
// React Target: Zustand store slice (persist middleware optional)
// RULE: Only UI state goes here. Server/async data belongs in TanStack Query.

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// TODO: Auto-generate this interface from st.session_state key usage analysis.
// The compiler scans all st.session_state[key] reads and writes in the source
// and populates the fields below with inferred types and defaults.
//
// Example derived interface (replace with actual keys from conversion-manifest.json):
//
// interface DashboardStore {
//   activeFilter: string | null;
//   sidebarOpen: boolean;
//   selectedRowId: number | null;
//   setActiveFilter: (filter: string | null) => void;
//   setSidebarOpen: (open: boolean) => void;
//   setSelectedRowId: (id: number | null) => void;
// }

interface SessionStore {
  // TODO: populate from conversion-manifest.json session_state_keys
  // Each key maps to: { type, default, setter_name }
  [key: string]: unknown;
}

// TODO: Choose one of the two patterns below based on build-plan.json `persist` flag.

// --- Pattern A: No persistence (default) ---
// Use when Streamlit source does NOT check for existing values on first load.
export const useSessionStore = create<SessionStore>()((set) => ({
  // TODO: initialise each key with its default value from conversion-manifest.json
  // Example:
  // activeFilter: null,
  // sidebarOpen: true,
  // setActiveFilter: (filter) => set({ activeFilter: filter }),
  // toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
}));

// --- Pattern B: Persistent (use when source checks for existing values on load) ---
// export const useSessionStore = create<SessionStore>()(
//   persist(
//     (set) => ({
//       // TODO: same fields as Pattern A
//     }),
//     {
//       name: 'session-storage',
//       // TODO: optionally specify partialize to only persist specific keys
//       // partialize: (state) => ({ activeFilter: state.activeFilter }),
//     }
//   )
// );
