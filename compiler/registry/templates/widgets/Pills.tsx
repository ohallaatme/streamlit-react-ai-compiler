// compiler/registry/templates/widgets/Pills.tsx
// Template for: st.pills
// Skill: skill-widgets
// FSD Layer: features
// React Target: NextUI ButtonGroup as toggle (single or multi-select) + RHF useController

import { Button, ButtonGroup } from '@nextui-org/react';
import { useController, type Control } from 'react-hook-form';

export interface PillsProps {
  name: string;
  control?: Control<any>;
  label?: string;
  options: Array<string | { value: string; label: string; icon?: React.ReactNode }>;
  selectionMode?: 'single' | 'multi';
  helpText?: string;
  disabled?: boolean;
  defaultValue?: string | string[];
}

export function Pills({
  name,
  control,
  label,
  options,
  selectionMode = 'single',
  helpText,
  disabled,
  defaultValue,
}: PillsProps) {
  const { field, fieldState } = useController({
    name,
    control,
    defaultValue: defaultValue ?? (selectionMode === 'multi' ? [] : null),
  });

  const normalized = options.map((o) =>
    typeof o === 'string' ? { value: o, label: o } : o,
  );

  const isSelected = (val: string) =>
    selectionMode === 'multi'
      ? Array.isArray(field.value) && field.value.includes(val)
      : field.value === val;

  const toggle = (val: string) => {
    if (selectionMode === 'multi') {
      const arr: string[] = Array.isArray(field.value) ? field.value : [];
      field.onChange(arr.includes(val) ? arr.filter((v) => v !== val) : [...arr, val]);
    } else {
      field.onChange(field.value === val ? null : val);
    }
  };

  return (
    <div className="flex flex-col gap-1">
      {label && <span className="text-sm">{label}</span>}
      <ButtonGroup variant="flat" isDisabled={disabled}>
        {normalized.map((opt) => (
          <Button
            key={opt.value}
            color={isSelected(opt.value) ? 'primary' : 'default'}
            variant={isSelected(opt.value) ? 'solid' : 'bordered'}
            onPress={() => toggle(opt.value)}
            startContent={opt.icon}
          >
            {opt.label}
          </Button>
        ))}
      </ButtonGroup>
      {helpText && !fieldState.error && (
        <span className="text-xs text-default-500">{helpText}</span>
      )}
      {fieldState.error && (
        <span className="text-xs text-danger">{fieldState.error.message}</span>
      )}
    </div>
  );
}
