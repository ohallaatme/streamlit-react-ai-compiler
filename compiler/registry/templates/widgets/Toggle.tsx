// compiler/registry/templates/widgets/Toggle.tsx
// Template for: st.toggle
// Skill: skill-widgets
// FSD Layer: features
// React Target: NextUI Switch + RHF useController

import { Switch } from '@nextui-org/react';
import { useController, type Control } from 'react-hook-form';

export interface ToggleProps {
  name: string;
  control?: Control<any>;
  label?: string;
  helpText?: string;
  disabled?: boolean;
  defaultValue?: boolean;
}

export function Toggle({
  name,
  control,
  label,
  helpText,
  disabled,
  defaultValue = false,
}: ToggleProps) {
  const { field, fieldState } = useController({ name, control, defaultValue });

  return (
    <div className="flex flex-col">
      <Switch
        name={field.name}
        ref={field.ref}
        isSelected={!!field.value}
        onValueChange={field.onChange}
        onBlur={field.onBlur}
        isDisabled={disabled}
      >
        {label}
      </Switch>
      {helpText && !fieldState.error && (
        <span className="text-xs text-default-500">{helpText}</span>
      )}
      {fieldState.error && (
        <span className="text-xs text-danger">{fieldState.error.message}</span>
      )}
    </div>
  );
}
