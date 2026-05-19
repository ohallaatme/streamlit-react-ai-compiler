// compiler/registry/templates/widgets/SelectSlider.tsx
// Template for: st.select_slider
// Skill: skill-widgets
// FSD Layer: features
// React Target: NextUI Slider (discrete steps with marks) + RHF useController

import { Slider as NextUISlider } from '@nextui-org/react';
import { useController, type Control } from 'react-hook-form';

export interface SelectSliderProps<T extends string | number = string> {
  name: string;
  control?: Control<any>;
  label?: string;
  options: T[];
  helpText?: string;
  disabled?: boolean;
  defaultValue?: T | [T, T];
  range?: boolean;
}

export function SelectSlider<T extends string | number = string>({
  name,
  control,
  label,
  options,
  helpText,
  disabled,
  defaultValue,
  range = false,
}: SelectSliderProps<T>) {
  const { field, fieldState } = useController({
    name,
    control,
    defaultValue:
      defaultValue ?? (range ? [options[0], options[options.length - 1]] : options[0]),
  });

  const toIndex = (val: T): number => Math.max(0, options.indexOf(val));
  const fromIndex = (idx: number): T => options[idx] ?? options[0];

  const sliderValue: number | number[] = range
    ? Array.isArray(field.value)
      ? [toIndex(field.value[0]), toIndex(field.value[1])]
      : [0, options.length - 1]
    : toIndex(field.value);

  return (
    <div className="flex flex-col gap-1">
      <NextUISlider
        label={label}
        minValue={0}
        maxValue={options.length - 1}
        step={1}
        marks={options.map((o, i) => ({ value: i, label: String(o) }))}
        value={sliderValue}
        onChange={(v) => {
          if (Array.isArray(v)) field.onChange([fromIndex(v[0]), fromIndex(v[1])]);
          else field.onChange(fromIndex(v));
        }}
        isDisabled={disabled}
      />
      {helpText && !fieldState.error && (
        <span className="text-xs text-default-500">{helpText}</span>
      )}
      {fieldState.error && (
        <span className="text-xs text-danger">{fieldState.error.message}</span>
      )}
    </div>
  );
}
