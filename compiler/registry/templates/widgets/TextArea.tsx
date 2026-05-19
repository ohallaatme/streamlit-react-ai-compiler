// compiler/registry/templates/widgets/TextArea.tsx
// Template for: st.text_area
// Skill: skill-widgets
// FSD Layer: features
// React Target: NextUI Textarea + RHF useController + Zod z.string()

import { Textarea } from '@nextui-org/react';
import { useController, type Control } from 'react-hook-form';

export interface TextAreaProps {
  name: string;
  control?: Control<any>;
  label?: string;
  placeholder?: string;
  maxChars?: number;
  height?: number;
  helpText?: string;
  disabled?: boolean;
  defaultValue?: string;
  minRows?: number;
  maxRows?: number;
}

export function TextArea({
  name,
  control,
  label,
  placeholder,
  maxChars,
  height,
  helpText,
  disabled,
  defaultValue = '',
  minRows = 3,
  maxRows = 8,
}: TextAreaProps) {
  const { field, fieldState } = useController({ name, control, defaultValue });

  return (
    <Textarea
      name={field.name}
      ref={field.ref}
      value={field.value ?? ''}
      onValueChange={field.onChange}
      onBlur={field.onBlur}
      label={label}
      placeholder={placeholder}
      maxLength={maxChars}
      minRows={minRows}
      maxRows={maxRows}
      isDisabled={disabled}
      isInvalid={!!fieldState.error}
      errorMessage={fieldState.error?.message}
      description={helpText}
      style={height ? { minHeight: height } : undefined}
    />
  );
}
