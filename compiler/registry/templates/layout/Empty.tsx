// Template for: st.empty
// Skill: skill-layout
// FSD Layer: widgets
// React Target: div placeholder with conditional render
// st.empty() creates a single-element container that can be overwritten later.
// In React: render children when present, maintain DOM position when absent.

import React from 'react';

interface EmptyProps {
  // TODO: children are injected when the placeholder is later populated
  children?: React.ReactNode;
  // TODO: minHeight preserves layout space when empty (optional, in px)
  minHeight?: number;
  className?: string;
}

export function Empty({ children, minHeight, className = '' }: EmptyProps) {
  const style = minHeight ? { minHeight: `${minHeight}px` } : undefined;

  if (!children) {
    // Placeholder: maintains layout position but renders nothing visible
    return (
      <div
        className={`empty-placeholder ${className}`}
        style={style}
        aria-hidden="true"
      />
    );
  }

  return (
    <div className={className} style={style}>
      {children}
    </div>
  );
}
