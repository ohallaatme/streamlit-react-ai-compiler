// Template for: st.container
// Skill: skill-layout
// FSD Layer: widgets
// React Target: plain div wrapper OR NextUI Card when border=True

import React from 'react';
import { Card } from '@nextui-org/react';

interface ContainerProps {
  // TODO: border from st.container(border=True)
  border?: boolean;
  // TODO: height from st.container(height=N) — maps to max-h-{N} with overflow-y-auto
  height?: number | string;
  children: React.ReactNode;
  className?: string;
}

export function Container({
  border = false,
  height,
  children,
  className = '',
}: ContainerProps) {
  const heightStyle = height
    ? { maxHeight: typeof height === 'number' ? `${height}px` : height, overflowY: 'auto' as const }
    : undefined;

  if (border) {
    return (
      <Card
        className={`p-4 ${className}`}
        style={heightStyle}
      >
        {children}
      </Card>
    );
  }

  return (
    <div
      className={`p-4 ${className}`}
      style={heightStyle}
    >
      {children}
    </div>
  );
}
