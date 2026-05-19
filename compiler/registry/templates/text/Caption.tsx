// Template for: st.caption
// Skill: skill-text
// FSD Layer: widgets
// React Target: Muted small text (no external dependency)

import React from 'react';

interface CaptionProps {
  // TODO: text from st.caption(body) first positional argument
  text: string;
  className?: string;
}

export function Caption({ text, className = '' }: CaptionProps) {
  return (
    <p className={`text-sm text-default-400 leading-relaxed ${className}`}>
      {text}
    </p>
  );
}
