// compiler/registry/templates/widgets/TextInput.tsx
// Template for: st.text_input
// Skill: skill-widgets
// FSD Layer: features
// React Target: NextUI Input + RHF useController + Zod z.string()

import { Input } from '@nextui-org/react';
import { useController, type Control } from 'react-hook-form';

export interface TextInputProps {
  name: string;
  control?: Control<any>;
  label?: string;
  placeholder?: string;
  maxChars?: number;
  password?: boolean;
  helpText?: string;
  disabled?: boolean;
  defaultValue?: string;
  autoComplete?: string;
}

export function TextInput({
  name,
  control,
  label,
  placeholder,
  maxChars,
  password,
  helpText,
  disabled,
  defaultValue = '',
  autoComplete,
}: TextInputProps) {
  const { field, fieldState } = useController({ name, control, defaultValue });

  return (
    <Input
      type={password ? 'password' : 'text'}
      name={field.name}
      ref={field.ref}
      value={field.value ?? ''}
      onValueChange={field.onChange}
      onBlur={field.onBlur}
      label={label}
      placeholder={placeholder}
      maxLength={maxChars}
      isDisabled={disabled}
      isInvalid={!!fieldState.error}
      errorMessage={fieldState.error?.message}
      description={helpText}
      autoComplete={autoComplete}
    />
  );
}
