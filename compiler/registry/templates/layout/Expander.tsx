// Template for: st.expander
// Skill: skill-layout
// FSD Layer: widgets
// React Target: NextUI Accordion + AutoAnimate for smooth open/close animation

import React from 'react';
import { Accordion, AccordionItem } from '@nextui-org/react';
import { useAutoAnimate } from '@formkit/auto-animate/react';

interface ExpanderProps {
  // TODO: label from st.expander(label) first positional argument
  label: string;
  // TODO: defaultOpen from st.expander(expanded=True)
  defaultOpen?: boolean;
  children: React.ReactNode;
}

export function Expander({ label, defaultOpen = false, children }: ExpanderProps) {
  const [animRef] = useAutoAnimate<HTMLDivElement>();

  return (
    <Accordion
      defaultSelectedKeys={defaultOpen ? ['expander-item'] : []}
      className="px-0"
      itemClasses={{ base: 'border border-default-200 rounded-lg' }}
    >
      <AccordionItem
        key="expander-item"
        aria-label={label}
        title={<span className="text-sm font-medium text-foreground">{label}</span>}
      >
        {/* AutoAnimate ref enables smooth height transition on expand/collapse */}
        <div ref={animRef} className="pb-2">
          {children}
        </div>
      </AccordionItem>
    </Accordion>
  );
}
