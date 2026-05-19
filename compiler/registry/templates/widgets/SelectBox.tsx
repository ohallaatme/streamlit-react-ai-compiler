// compiler/registry/templates/widgets/SelectBox.tsx
// Template for: st.selectbox
// Skill: skill-widgets
// FSD Layer: features
// React Target: NextUI Select (single selection) + RHF useController

import { Select, SelectItem } from '@nextui-org/react';
import { useController, type Control } from 'react-hook-form';

export interface SelectBoxProps {
  name: string;
  control?: Control<any>;
  label?: string;
  options: Array<string | { value: string; label: string }>;
  placeholder?: string;
  helpText?: string;
  disabled?: boolean;
  defaultValue?: string;
}

export function SelectBox({
  name,
  control,
  label,
  options,
  placeholder,
  helpText,
  disabled,
  defaultValue,
}: SelectBoxProps) {
  const { field, fieldState } = useController({ name, control, defaultValue });

  const normalized = options.map((o) =>
    typeof o === 'string' ? { value: o, label: o } : o,
  );

  return (
    <Select
      label={label}
      placeholder={placeholder}
      selectionMode="single"
      selectedKeys={field.value ? [String(field.value)] : []}
      onSelectionChange={(keys) => {
        const next = Array.from(keys as Set<React.Key>)[0];
        field.onChange(next != null ? String(next) : null);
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
