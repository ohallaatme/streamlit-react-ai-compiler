// compiler/registry/templates/widgets/ColorPicker.tsx
// Template for: st.color_picker
// Skill: skill-widgets
// FSD Layer: features
// React Target: react-colorful HexColorPicker inside NextUI Popover + RHF useController

import { HexColorPicker } from 'react-colorful';
import { Popover, PopoverTrigger, PopoverContent, Input } from '@nextui-org/react';
import { useController, type Control } from 'react-hook-form';

export interface ColorPickerProps {
  name: string;
  control?: Control<any>;
  label?: string;
  helpText?: string;
  disabled?: boolean;
  defaultValue?: string; // "#rrggbb"
}

export function ColorPicker({
  name,
  control,
  label,
  helpText,
  disabled,
  defaultValue = '#000000',
}: ColorPickerProps) {
  const { field, fieldState } = useController({ name, control, defaultValue });
  const color: string = field.value ?? defaultValue;

  return (
    <div className="flex flex-col gap-1">
      {label && <span className="text-sm">{label}</span>}
      <Popover placement="bottom-start">
        <PopoverTrigger>
          <button
            type="button"
            disabled={disabled}
            className="flex items-center gap-2 rounded border border-default-200 px-3 py-2"
            aria-label={label ?? 'Color picker'}
          >
            <span
              className="h-5 w-5 rounded border border-default-300"
              style={{ background: color }}
            />
            <span className="font-mono text-sm">{color}</span>
          </button>
        </PopoverTrigger>
        <PopoverContent className="p-3">
          <HexColorPicker color={color} onChange={field.onChange} />
          <Input
            size="sm"
            value={color}
            onValueChange={field.onChange}
            className="mt-2"
            classNames={{ input: 'font-mono' }}
          />
        </PopoverContent>
      </Popover>
      {helpText && !fieldState.error && (
        <span className="text-xs text-default-500">{helpText}</span>
      )}
      {fieldState.error && (
        <span className="text-xs text-danger">{fieldState.error.message}</span>
      )}
    </div>
  );
}
