// Template for: st.header
// Skill: skill-text
// FSD Layer: widgets
// React Target: h2 heading with Tailwind typography

import React from 'react';

interface HeaderProps {
  // TODO: text from st.header(body) first positional argument
  text: string;
  // TODO: anchor from st.header(anchor=...) — enables scroll-target linking
  anchor?: string;
  // TODO: divider from st.header(divider=True) — renders a bottom border
  divider?: boolean;
}

export function Header({ text, anchor, divider = false }: HeaderProps) {
  const heading = (
    <h2
      className={[
        'text-2xl font-semibold text-foreground mt-6 mb-2',
        divider ? 'pb-2 border-b border-default-200' : '',
      ].join(' ')}
    >
      {text}
    </h2>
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
