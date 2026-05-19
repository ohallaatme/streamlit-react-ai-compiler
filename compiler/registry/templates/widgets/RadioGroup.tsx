// compiler/registry/templates/widgets/RadioGroup.tsx
// Template for: st.radio
// Skill: skill-widgets
// FSD Layer: features
// React Target: NextUI RadioGroup (React Aria under the hood) + RHF useController

import { RadioGroup as NextUIRadioGroup, Radio } from '@nextui-org/react';
import { useController, type Control } from 'react-hook-form';

export interface RadioGroupProps {
  name: string;
  control?: Control<any>;
  label?: string;
  options: Array<string | { value: string; label: string; description?: string }>;
  orientation?: 'horizontal' | 'vertical';
  helpText?: string;
  disabled?: boolean;
  defaultValue?: string;
}

export function RadioGroup({
  name,
  control,
  label,
  options,
  orientation = 'vertical',
  helpText,
  disabled,
  defaultValue,
}: RadioGroupProps) {
  const { field, fieldState } = useController({ name, control, defaultValue });

  const normalized = options.map((o) =>
    typeof o === 'string' ? { value: o, label: o } : o,
  );

  return (
    <NextUIRadioGroup
      label={label}
      value={field.value ?? ''}
      onValueChange={field.onChange}
      orientation={orientation}
      isDisabled={disabled}
      isInvalid={!!fieldState.error}
      errorMessage={fieldState.error?.message}
      description={helpText}
    >
      {normalized.map((opt) => (
        <Radio key={opt.value} value={opt.value} description={opt.description}>
          {opt.label}
        </Radio>
      ))}
    </NextUIRadioGroup>
  );
}
