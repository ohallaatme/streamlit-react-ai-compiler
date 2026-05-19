// Template for: st.toast
// Skill: skill-status
// FSD Layer: widgets
// React Target: Sonner toast() — imperative, always transient
// This file exports a helper function, NOT a JSX component.
// The <Toaster /> provider must exist in react-app/src/app/providers.tsx (Composer adds it).

import { toast } from 'sonner';

interface ToastOptions {
  // TODO: message from st.toast(body) first positional argument
  message: string;
  // TODO: icon from st.toast(icon=...) — emoji or React node
  icon?: string;
  duration?: number; // ms — default 4000
  id?: string;       // deduplication key
}

/**
 * showToast — call imperatively inside an event handler or effect.
 * Never call this during render.
 *
 * Usage (compiler inlines this at the call site):
 *   showToast({ message: 'Hello!', icon: '👋' });
 */
export function showToast({ message, icon, duration = 4000, id }: ToastOptions) {
  toast(message, {
    icon,
    duration,
    id,
  });
}

// Re-export Sonner's typed toast for direct use at call sites
export { toast };
