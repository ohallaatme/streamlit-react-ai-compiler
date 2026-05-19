// Template for: st.progress
// Skill: skill-status
// FSD Layer: widgets
// React Target: NextUI Progress bar
// value is always inline/persistent — no toast variant

import React from 'react';
import { Progress } from '@nextui-org/react';

interface ProgressProps {
  // TODO: value from st.progress(value) — 0-100 integer or 0.0-1.0 float
  value: number;
  // TODO: text from st.progress(text=...) — optional label shown above bar
  text?: string;
  // TODO: compiler normalises float (0-1) to integer (0-100) at compile time
  // Set normalised=true when source uses 0-1 float range
  normalised?: boolean;
  color?: 'default' | 'primary' | 'secondary' | 'success' | 'warning' | 'danger';
}

export function ProgressBar({
  value,
  text,
  normalised = false,
  color = 'primary',
}: ProgressProps) {
  // Normalise 0-1 float to 0-100 if source uses fractional values
  const displayValue = normalised ? Math.round(value * 100) : value;

  return (
    <Progress
      value={displayValue}
      label={text}
      showValueLabel={!!text}
      color={color}
      className="max-w-full"
      aria-label={text ?? 'Progress'}
    />
  );
}
