// Template for: st.badge
// Skill: skill-text
// FSD Layer: widgets
// React Target: NextUI Chip

import React from 'react';
import { Chip } from '@nextui-org/react';

// Streamlit color string → NextUI Chip color
const colorMap: Record<string, 'default' | 'primary' | 'secondary' | 'success' | 'warning' | 'danger'> = {
  blue: 'primary',
  green: 'success',
  red: 'danger',
  orange: 'warning',
  violet: 'secondary',
  gray: 'default',
  grey: 'default',
};

interface BadgeProps {
  // TODO: label from st.badge(body) first positional argument
  label: string;
  // TODO: color from st.badge(color=...) — maps via colorMap above
  color?: string;
  icon?: React.ReactNode;
}

export function Badge({ label, color = 'blue', icon }: BadgeProps) {
  const chipColor = colorMap[color.toLowerCase()] ?? 'default';

  return (
    <Chip
      color={chipColor}
      variant="flat"
      size="sm"
      startContent={icon}
    >
      {label}
    </Chip>
  );
}
