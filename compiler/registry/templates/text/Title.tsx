// Template for: st.title
// Skill: skill-text
// FSD Layer: widgets
// React Target: h1 heading with Tailwind typography

import React from 'react';

interface TitleProps {
  // TODO: text from st.title(body) first positional argument
  text: string;
  // TODO: anchor from st.title(anchor=...) — enables scroll-target linking
  anchor?: string;
}

export function Title({ text, anchor }: TitleProps) {
  const heading = (
    <h1 className="text-4xl font-bold tracking-tight text-foreground leading-tight">
      {text}
    </h1>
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
