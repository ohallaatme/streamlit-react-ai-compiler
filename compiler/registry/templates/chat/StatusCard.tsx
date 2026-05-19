// compiler/registry/templates/chat/StatusCard.tsx
// Template for: st.status
// Skill: skill-chat
// FSD Layer: widgets
// React Target: Collapsible streaming status card with spinner (running), check (complete), X (error)
//
// Nesting: st.status context managers compile to nested <StatusCard> children.
// Framer Motion AnimatePresence + motion.div animate the body open/close.

import { useState, useCallback } from 'react';
import { Spinner } from '@nextui-org/react';
import { AnimatePresence, motion } from 'framer-motion';

export interface StatusCardProps {
  label: string;
  state: 'running' | 'complete' | 'error';
  children?: React.ReactNode;    // Sub-step content or nested <StatusCard> components
  expanded?: boolean;            // Initial expansion state; defaults to true
  errorMessage?: string;         // Shown in body when state === 'error'
}

// ---------------------------------------------------------------------------
// Icon components
// ---------------------------------------------------------------------------

function CheckIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor"
         className="w-4 h-4 text-success flex-shrink-0" aria-hidden="true">
      <path fillRule="evenodd"
            d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z"
            clipRule="evenodd" />
    </svg>
  );
}

function XIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor"
         className="w-4 h-4 text-danger flex-shrink-0" aria-hidden="true">
      <path fillRule="evenodd"
            d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM8.28 7.22a.75.75 0 0 0-1.06 1.06L8.94 10l-1.72 1.72a.75.75 0 1 0 1.06 1.06L10 11.06l1.72 1.72a.75.75 0 1 0 1.06-1.06L11.06 10l1.72-1.72a.75.75 0 0 0-1.06-1.06L10 8.94 8.28 7.22Z"
            clipRule="evenodd" />
    </svg>
  );
}

function ChevronIcon({ isOpen }: { isOpen: boolean }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor"
         className={`w-4 h-4 text-default-400 transition-transform duration-200 flex-shrink-0 ${isOpen ? 'rotate-180' : ''}`}
         aria-hidden="true">
      <path fillRule="evenodd"
            d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.168l3.71-3.938a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z"
            clipRule="evenodd" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Border and icon lookup by state
// ---------------------------------------------------------------------------

const STATE_BORDER: Record<StatusCardProps['state'], string> = {
  running:  'border-default-300',
  complete: 'border-success/30',
  error:    'border-danger/30',
};

// ---------------------------------------------------------------------------
// Exported component
// ---------------------------------------------------------------------------

export function StatusCard({
  label,
  state,
  children,
  expanded = true,
  errorMessage,
}: StatusCardProps) {
  // TODO: implement from skill-chat.md
  // - Header button is non-interactive while state === 'running'
  // - Framer Motion AnimatePresence animates body height on open/close
  // - Nested <StatusCard> children render as sub-steps with left indent

  const [isOpen, setIsOpen] = useState(expanded);

  const toggleOpen = useCallback(() => {
    if (state !== 'running') {
      setIsOpen(o => !o);
    }
  }, [state]);

  const bodyContent = state === 'error' ? (errorMessage ?? 'An error occurred.') : children;

  return (
    <div
      className={`rounded-xl border p-3 text-sm transition-colors ${STATE_BORDER[state]}`}
      role="status"
      aria-label={`${label} — ${state}`}
    >
      {/* Header row */}
      <button
        onClick={toggleOpen}
        disabled={state === 'running'}
        aria-expanded={state !== 'running' ? isOpen : undefined}
        className={`flex w-full items-center gap-2 text-left ${
          state === 'running' ? 'cursor-default pointer-events-none' : 'cursor-pointer'
        }`}
      >
        {/* State icon */}
        {state === 'running' && <Spinner size="sm" className="flex-shrink-0" />}
        {state === 'complete' && <CheckIcon />}
        {state === 'error' && <XIcon />}

        <span className="flex-1 font-medium text-default-700">{label}</span>

        {/* Chevron only when toggling is possible */}
        {state !== 'running' && <ChevronIcon isOpen={isOpen} />}
      </button>

      {/* Animated body */}
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            key="body"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeInOut' }}
            className="overflow-hidden"
          >
            <div className="mt-2 pl-6 text-default-500 text-xs leading-relaxed">
              {bodyContent}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
