// compiler/registry/templates/widgets/NumberInput.tsx
// Template for: st.number_input
// Skill: skill-widgets
// FSD Layer: features
// React Target: NextUI Input[type=number] + RHF useController + Zod z.number()

import { Input } from '@nextui-org/react';
import { useController, type Control } from 'react-hook-form';

export interface NumberInputProps {
  name: string;
  control?: Control<any>;
  label?: string;
  placeholder?: string;
  min?: number;
  max?: number;
  step?: number;
  helpText?: string;
  disabled?: boolean;
  defaultValue?: number | null;
  format?: string;
}

export function NumberInput({
  name,
  control,
  label,
  placeholder,
  min,
  max,
  step = 1,
  helpText,
  disabled,
  defaultValue = null,
}: NumberInputProps) {
  const { field, fieldState } = useController({ name, control, defaultValue });

  return (
    <Input
      type="number"
      name={field.name}
      ref={field.ref}
      value={field.value == null ? '' : String(field.value)}
      onChange={(e) => {
        const raw = e.target.value;
        field.onChange(raw === '' ? null : Number(raw));
      }}
      onBlur={field.onBlur}
      label={label}
      placeholder={placeholder}
      min={min}
      max={max}
      step={step}
      isDisabled={disabled}
      isInvalid={!!fieldState.error}
      errorMessage={fieldState.error?.message}
      description={helpText}
    />
  );
}
