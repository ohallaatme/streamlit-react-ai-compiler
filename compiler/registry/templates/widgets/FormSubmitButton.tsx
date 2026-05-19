// compiler/registry/templates/widgets/FormSubmitButton.tsx
// Template for: st.form_submit_button
// Skill: skill-widgets
// FSD Layer: features
// React Target: NextUI Button[type=submit] reading RHF form state

import { Button as NextUIButton } from '@nextui-org/react';
import { useFormContext } from 'react-hook-form';
import type { StreamlitButtonType } from './Button';

export interface FormSubmitButtonProps {
  label: string;
  type?: StreamlitButtonType;
  disabled?: boolean;
  helpText?: string;
  useContainerWidth?: boolean;
}

export function FormSubmitButton({
  label,
  type = 'primary',
  disabled,
  helpText,
  useContainerWidth,
}: FormSubmitButtonProps) {
  const ctx = useFormContext();
  const isSubmitting = ctx?.formState.isSubmitting ?? false;

  const variant = type === 'primary' ? 'solid' : type === 'tertiary' ? 'light' : 'bordered';
  const color = type === 'primary' ? 'primary' : 'default';

  return (
    <NextUIButton
      type="submit"
      color={color}
      variant={variant}
      isDisabled={disabled || isSubmitting}
      isLoading={isSubmitting}
      fullWidth={useContainerWidth}
      title={helpText}
    >
      {label}
    </NextUIButton>
  );
}
