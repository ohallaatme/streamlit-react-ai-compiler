// Template for: st.popover
// Skill: skill-layout
// FSD Layer: widgets
// React Target: NextUI Popover

import React from 'react';
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
  Button,
} from '@nextui-org/react';

interface PopoverProps {
  // TODO: label from st.popover(label) — used as trigger button text
  label: string;
  children: React.ReactNode;
  placement?: 'top' | 'bottom' | 'left' | 'right' | 'bottom-start' | 'bottom-end';
  // TODO: compiler may replace Button trigger with the actual trigger element
  // if the Streamlit source wraps an existing widget inside st.popover
  triggerElement?: React.ReactNode;
}

export function AppPopover({
  label,
  children,
  placement = 'bottom',
  triggerElement,
}: PopoverProps) {
  return (
    <Popover placement={placement}>
      <PopoverTrigger>
        {triggerElement ?? (
          <Button variant="flat" size="sm">
            {label}
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent>
        <div className="p-4 max-w-sm">
          {children}
        </div>
      </PopoverContent>
    </Popover>
  );
}
