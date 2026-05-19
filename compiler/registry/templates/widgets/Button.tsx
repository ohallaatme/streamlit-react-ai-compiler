// compiler/registry/templates/widgets/Button.tsx
// Template for: st.button
// Skill: skill-widgets
// FSD Layer: shared/ui
// React Target: NextUI Button

import { Button as NextUIButton, type ButtonProps as NextUIButtonProps } from '@nextui-org/react';

export type StreamlitButtonType = 'primary' | 'secondary' | 'tertiary';

export interface ButtonProps {
  label: string;
  onClick?: () => void;
  type?: StreamlitButtonType;
  disabled?: boolean;
  helpText?: string;
  useContainerWidth?: boolean;
  icon?: React.ReactNode;
}

const typeToColor: Record<StreamlitButtonType, NextUIButtonProps['color']> = {
  primary: 'primary',
  secondary: 'default',
  tertiary: 'default',
};

const typeToVariant: Record<StreamlitButtonType, NextUIButtonProps['variant']> = {
  primary: 'solid',
  secondary: 'bordered',
  tertiary: 'light',
};

export function Button({
  label,
  onClick,
  type = 'secondary',
  disabled,
  helpText,
  useContainerWidth,
  icon,
}: ButtonProps) {
  return (
    <NextUIButton
      color={typeToColor[type]}
      variant={typeToVariant[type]}
      isDisabled={disabled}
      onPress={onClick}
      fullWidth={useContainerWidth}
      startContent={icon}
      title={helpText}
    >
      {label}
    </NextUIButton>
  );
}
