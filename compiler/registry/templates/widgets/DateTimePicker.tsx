// compiler/registry/templates/widgets/DateTimePicker.tsx
// Template for: st.datetime_input
// Skill: skill-widgets
// FSD Layer: features
// React Target: React Aria DatePicker with granularity="minute" + RHF useController

import { DatePicker as NextUIDatePicker } from '@nextui-org/react';
import { parseDateTime, type DateValue } from '@internationalized/date';
import { useController, type Control } from 'react-hook-form';

export interface DateTimePickerProps {
  name: string;
  control?: Control<any>;
  label?: string;
  min?: string; // ISO yyyy-mm-ddTHH:mm
  max?: string;
  helpText?: string;
  disabled?: boolean;
  defaultValue?: string | null;
  step?: number; // minute granularity step
}

export function DateTimePicker({
  name,
  control,
  label,
  min,
  max,
  helpText,
  disabled,
  defaultValue = null,
}: DateTimePickerProps) {
  const { field, fieldState } = useController({ name, control, defaultValue });

  const value: DateValue | null = field.value ? parseDateTime(field.value) : null;

  return (
    <NextUIDatePicker
      label={label}
      // @ts-expect-error granularity supported by underlying aria component
      granularity="minute"
      hideTimeZone
      value={value}
      onChange={(v) => field.onChange(v?.toString() ?? null)}
      minValue={min ? parseDateTime(min) : undefined}
      maxValue={max ? parseDateTime(max) : undefined}
      isDisabled={disabled}
      isInvalid={!!fieldState.error}
      errorMessage={fieldState.error?.message}
      description={helpText}
    />
  );
}
