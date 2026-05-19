// compiler/registry/templates/widgets/TimePicker.tsx
// Template for: st.time_input
// Skill: skill-widgets
// FSD Layer: features
// React Target: React Aria TimeField + RHF useController

import { TimeInput } from '@nextui-org/react';
import { parseTime, type TimeValue } from '@internationalized/date';
import { useController, type Control } from 'react-hook-form';

export interface TimePickerProps {
  name: string;
  control?: Control<any>;
  label?: string;
  helpText?: string;
  disabled?: boolean;
  defaultValue?: string | null; // "HH:mm" or "HH:mm:ss"
  step?: number; // seconds
}

export function TimePicker({
  name,
  control,
  label,
  helpText,
  disabled,
  defaultValue = null,
}: TimePickerProps) {
  const { field, fieldState } = useController({ name, control, defaultValue });

  const value: TimeValue | null = field.value ? parseTime(field.value) : null;

  return (
    <TimeInput
      label={label}
      value={value}
      onChange={(v) => field.onChange(v?.toString() ?? null)}
      isDisabled={disabled}
      isInvalid={!!fieldState.error}
      errorMessage={fieldState.error?.message}
      description={helpText}
    />
  );
}
