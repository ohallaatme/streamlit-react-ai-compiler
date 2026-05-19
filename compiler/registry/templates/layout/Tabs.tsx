// Template for: st.tabs
// Skill: skill-layout
// FSD Layer: widgets
// React Target: NextUI Tabs + Tab

import React from 'react';
import { Tabs, Tab } from '@nextui-org/react';

interface TabItem {
  label: string;
  content: React.ReactNode;
}

interface TabsProps {
  // TODO: tabs array populated from st.tabs(["Tab1", "Tab2"]) argument
  tabs: TabItem[];
  defaultTab?: string; // slug of the default selected tab
  variant?: 'solid' | 'bordered' | 'light' | 'underlined';
  color?: 'default' | 'primary' | 'secondary' | 'success' | 'warning' | 'danger';
}

// TODO: compiler generates slugs at compile time from label strings
function slugify(label: string): string {
  return label.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
}

export function PageTabs({
  tabs,
  defaultTab,
  variant = 'underlined',
  color = 'primary',
}: TabsProps) {
  const defaultKey = defaultTab ?? slugify(tabs[0]?.label ?? '');

  return (
    <Tabs
      aria-label="Page tabs"
      defaultSelectedKey={defaultKey}
      variant={variant}
      color={color}
      classNames={{ tabList: 'gap-4' }}
    >
      {tabs.map((tab) => (
        <Tab key={slugify(tab.label)} title={tab.label}>
          <div className="pt-4">{tab.content}</div>
        </Tab>
      ))}
    </Tabs>
  );
}
