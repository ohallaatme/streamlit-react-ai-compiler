// compiler/registry/templates/widgets/SegmentedControl.tsx
// Template for: st.segmented_control
// Skill: skill-widgets
// FSD Layer: features
// React Target: NextUI Tabs (styled as a button-group segmented control) + RHF useController

import { Tabs, Tab } from '@nextui-org/react';
import { useController, type Control } from 'react-hook-form';

export interface SegmentedControlProps {
  name: string;
  control?: Control<any>;
  label?: string;
  options: Array<string | { value: string; label: string; icon?: React.ReactNode }>;
  helpText?: string;
  disabled?: boolean;
  defaultValue?: string;
}

export function SegmentedControl({
  name,
  control,
  label,
  options,
  helpText,
  disabled,
  defaultValue,
}: SegmentedControlProps) {
  const { field, fieldState } = useController({
    name,
    control,
    defaultValue: defaultValue ?? (typeof options[0] === 'string' ? options[0] : options[0]?.value),
  });

  const normalized = options.map((o) =>
    typeof o === 'string' ? { value: o, label: o } : o,
  );

  return (
    <div className="flex flex-col gap-1">
      {label && <span className="text-sm">{label}</span>}
      <Tabs
        aria-label={label ?? name}
        selectedKey={field.value ?? undefined}
        onSelectionChange={(k) => field.onChange(String(k))}
        isDisabled={disabled}
        variant="solid"
        classNames={{ tabList: 'rounded-lg' }}
      >
        {normalized.map((opt) => (
          <Tab key={opt.value} title={
            <span className="flex items-center gap-1">
              {opt.icon}
              {opt.label}
            </span>
          } />
        ))}
      </Tabs>
      {helpText && !fieldState.error && (
        <span className="text-xs text-default-500">{helpText}</span>
      )}
      {fieldState.error && (
        <span className="text-xs text-danger">{fieldState.error.message}</span>
      )}
    </div>
  );
}
