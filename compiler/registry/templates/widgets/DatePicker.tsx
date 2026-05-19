// compiler/registry/templates/widgets/DatePicker.tsx
// Template for: st.date_input
// Skill: skill-widgets
// FSD Layer: features
// React Target: React Aria DatePicker (via NextUI) + RHF useController

import { DatePicker as NextUIDatePicker } from '@nextui-org/react';
import { parseDate, type DateValue } from '@internationalized/date';
import { useController, type Control } from 'react-hook-form';

export interface DatePickerProps {
  name: string;
  control?: Control<any>;
  label?: string;
  min?: string; // ISO yyyy-mm-dd
  max?: string;
  helpText?: string;
  disabled?: boolean;
  defaultValue?: string | null;
  format?: string;
}

export function DatePicker({
  name,
  control,
  label,
  min,
  max,
  helpText,
  disabled,
  defaultValue = null,
}: DatePickerProps) {
  const { field, fieldState } = useController({ name, control, defaultValue });

  const value: DateValue | null = field.value ? parseDate(field.value) : null;

  return (
    <NextUIDatePicker
      label={label}
      value={value}
      onChange={(v) => field.onChange(v?.toString() ?? null)}
      minValue={min ? parseDate(min) : undefined}
      maxValue={max ? parseDate(max) : undefined}
      isDisabled={disabled}
      isInvalid={!!fieldState.error}
      errorMessage={fieldState.error?.message}
      description={helpText}
    />
  );
}
