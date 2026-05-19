// compiler/registry/templates/widgets/Slider.tsx
// Template for: st.slider
// Skill: skill-widgets
// FSD Layer: features
// React Target: NextUI Slider + RHF useController

import { Slider as NextUISlider } from '@nextui-org/react';
import { useController, type Control } from 'react-hook-form';

export interface SliderProps {
  name: string;
  control?: Control<any>;
  label?: string;
  min?: number;
  max?: number;
  step?: number;
  helpText?: string;
  disabled?: boolean;
  defaultValue?: number | [number, number];
  range?: boolean;
  formatValue?: (v: number) => string;
}

export function Slider({
  name,
  control,
  label,
  min = 0,
  max = 100,
  step = 1,
  helpText,
  disabled,
  defaultValue,
  range = false,
  formatValue,
}: SliderProps) {
  const { field, fieldState } = useController({
    name,
    control,
    defaultValue: defaultValue ?? (range ? [min, max] : min),
  });

  return (
    <div className="flex flex-col gap-1">
      <NextUISlider
        label={label}
        minValue={min}
        maxValue={max}
        step={step}
        value={field.value}
        onChange={(v) => field.onChange(v)}
        isDisabled={disabled}
        getValue={formatValue}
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
