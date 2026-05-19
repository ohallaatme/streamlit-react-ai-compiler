// compiler/registry/templates/widgets/MultiSelect.tsx
// Template for: st.multiselect
// Skill: skill-widgets
// FSD Layer: features
// React Target: NextUI Select (multiple selection) + RHF useController

import { Select, SelectItem } from '@nextui-org/react';
import { useController, type Control } from 'react-hook-form';

export interface MultiSelectProps {
  name: string;
  control?: Control<any>;
  label?: string;
  options: Array<string | { value: string; label: string }>;
  placeholder?: string;
  helpText?: string;
  disabled?: boolean;
  maxSelections?: number;
  defaultValue?: string[];
}

export function MultiSelect({
  name,
  control,
  label,
  options,
  placeholder,
  helpText,
  disabled,
  maxSelections,
  defaultValue = [],
}: MultiSelectProps) {
  const { field, fieldState } = useController({ name, control, defaultValue });

  const normalized = options.map((o) =>
    typeof o === 'string' ? { value: o, label: o } : o,
  );

  const currentValues: string[] = Array.isArray(field.value) ? field.value : [];

  return (
    <Select
      label={label}
      placeholder={placeholder}
      selectionMode="multiple"
      selectedKeys={new Set(currentValues)}
      onSelectionChange={(keys) => {
        const next = Array.from(keys as Set<React.Key>).map(String);
        if (maxSelections && next.length > maxSelections) return;
        field.onChange(next);
      }}
      onBlur={field.onBlur}
      isDisabled={disabled}
      isInvalid={!!fieldState.error}
      errorMessage={fieldState.error?.message}
      description={helpText}
    >
      {normalized.map((opt) => (
        <SelectItem key={opt.value} value={opt.value}>
          {opt.label}
        </SelectItem>
      ))}
    </Select>
  );
}
