// Template for: st.sidebar
// Skill: skill-layout
// FSD Layer: app (registered once in AppShell — not recreated per page)
// React Target: Fixed side panel with Zustand open/close state

import React from 'react';
// TODO: import from generated shared store — path set by compiler
// import { useDashboardStore } from '@/shared/lib/dashboardStore';

interface SidebarProps {
  children: React.ReactNode;
  width?: string; // Tailwind width class, e.g. 'w-64'
}

// TODO: compiler replaces this stub import with the actual generated store
function useSidebarOpen(): [boolean, () => void] {
  // Placeholder — replaced at compile time with:
  // const open = useDashboardStore(s => s.sidebarOpen);
  // const toggle = useDashboardStore(s => s.toggleSidebar);
  const [open, setOpen] = React.useState(true);
  return [open, () => setOpen((v) => !v)];
}

export function Sidebar({ children, width = 'w-64' }: SidebarProps) {
  const [isOpen] = useSidebarOpen();

  return (
    <aside
      className={[
        'fixed top-0 left-0 h-full bg-default-50 border-r border-default-200 z-40',
        'transition-transform duration-300 ease-in-out',
        width,
        isOpen ? 'translate-x-0' : '-translate-x-full',
      ].join(' ')}
      aria-label="Sidebar navigation"
    >
      <div className="flex flex-col h-full overflow-y-auto p-4">
        {children}
      </div>
    </aside>
  );
}

// Toggle button — renders outside the sidebar in the main layout
export function SidebarToggle() {
  const [, toggle] = useSidebarOpen();
  return (
    <button
      onClick={toggle}
      className="p-2 rounded-md text-default-600 hover:bg-default-100"
      aria-label="Toggle sidebar"
    >
      {/* TODO: replace with HeroIcon or NextUI icon */}
      &#9776;
    </button>
  );
}
