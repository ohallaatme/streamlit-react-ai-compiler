// compiler/registry/templates/widgets/Checkbox.tsx
// Template for: st.checkbox
// Skill: skill-widgets
// FSD Layer: features
// React Target: NextUI Checkbox + React Hook Form useController

import { Checkbox as NextUICheckbox } from '@nextui-org/react';
import { useController, type Control } from 'react-hook-form';

export interface CheckboxProps {
  name: string;
  control?: Control<any>;
  label?: string;
  helpText?: string;
  disabled?: boolean;
  defaultValue?: boolean;
}

export function Checkbox({
  name,
  control,
  label,
  helpText,
  disabled,
  defaultValue = false,
}: CheckboxProps) {
  const { field, fieldState } = useController({ name, control, defaultValue });

  return (
    <div className="flex flex-col">
      <NextUICheckbox
        name={field.name}
        ref={field.ref}
        isSelected={!!field.value}
        onValueChange={field.onChange}
        onBlur={field.onBlur}
        isDisabled={disabled}
        isInvalid={!!fieldState.error}
      >
        {label}
      </NextUICheckbox>
      {helpText && !fieldState.error && (
        <span className="ml-7 text-xs text-default-500">{helpText}</span>
      )}
      {fieldState.error && (
        <span className="ml-7 text-xs text-danger">{fieldState.error.message}</span>
      )}
    </div>
  );
}
