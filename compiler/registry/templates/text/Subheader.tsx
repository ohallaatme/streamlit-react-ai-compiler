// Template for: st.subheader
// Skill: skill-text
// FSD Layer: widgets
// React Target: h3 heading with Tailwind typography

import React from 'react';

interface SubheaderProps {
  // TODO: text from st.subheader(body) first positional argument
  text: string;
  // TODO: anchor from st.subheader(anchor=...) — enables scroll-target linking
  anchor?: string;
  // TODO: divider from st.subheader(divider=True) — renders a bottom border
  divider?: boolean;
}

export function Subheader({ text, anchor, divider = false }: SubheaderProps) {
  const heading = (
    <h3
      className={[
        'text-xl font-medium text-foreground mt-4 mb-1',
        divider ? 'pb-1 border-b border-default-200' : '',
      ].join(' ')}
    >
      {text}
    </h3>
  );

  if (anchor) {
    return (
      <section id={anchor} className="scroll-mt-16">
        {heading}
      </section>
    );
  }

  return heading;
}
