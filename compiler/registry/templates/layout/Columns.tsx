// Template for: st.columns
// Skill: skill-layout
// FSD Layer: widgets
// React Target: CSS Grid with Tailwind grid-cols-{n} or proportional col-span-*

import React from 'react';

interface ColumnsProps {
  // TODO: set by compiler from st.columns(spec) argument
  spec: number | number[];          // equal count (3) or relative widths ([1,2,3])
  gap?: 'small' | 'medium' | 'large'; // maps to gap-2 / gap-4 / gap-6
  children: React.ReactNode[];
}

const gapClass: Record<NonNullable<ColumnsProps['gap']>, string> = {
  small: 'gap-2',
  medium: 'gap-4',
  large: 'gap-6',
};

// TODO: compiler replaces this function with statically inferred Tailwind classes
function resolveGrid(spec: number | number[]): { container: string; spans: string[] } {
  if (typeof spec === 'number') {
    return { container: `grid grid-cols-${spec}`, spans: [] };
  }
  const total = spec.reduce((a, b) => a + b, 0);
  return {
    container: `grid grid-cols-${total}`,
    spans: spec.map((n) => `col-span-${n}`),
  };
}

export function Columns({ spec, gap = 'medium', children }: ColumnsProps) {
  const { container, spans } = resolveGrid(spec);
  const gapCls = gapClass[gap];

  if (spans.length === 0) {
    // Equal-width columns
    return (
      <div className={`${container} ${gapCls}`}>
        {children}
      </div>
    );
  }

  // Proportional columns — each child wrapped in a col-span div
  return (
    <div className={`${container} ${gapCls}`}>
      {React.Children.map(children, (child, i) => (
        <div className={spans[i] ?? ''}>{child}</div>
      ))}
    </div>
  );
}
