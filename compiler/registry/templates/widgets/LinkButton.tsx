// compiler/registry/templates/widgets/LinkButton.tsx
// Template for: st.link_button
// Skill: skill-widgets
// FSD Layer: shared/ui
// React Target: NextUI Button as anchor (external) or TanStack Router Link (internal)

import { Button as NextUIButton } from '@nextui-org/react';
import { Link } from '@tanstack/react-router';
import type { StreamlitButtonType } from './Button';

export interface LinkButtonProps {
  label: string;
  url: string;
  type?: StreamlitButtonType;
  disabled?: boolean;
  helpText?: string;
  useContainerWidth?: boolean;
  icon?: React.ReactNode;
}

function isExternal(url: string): boolean {
  return /^https?:\/\//i.test(url) || url.startsWith('mailto:') || url.startsWith('tel:');
}

export function LinkButton({
  label,
  url,
  type = 'secondary',
  disabled,
  helpText,
  useContainerWidth,
  icon,
}: LinkButtonProps) {
  const variant = type === 'primary' ? 'solid' : type === 'tertiary' ? 'light' : 'bordered';
  const color = type === 'primary' ? 'primary' : 'default';

  if (isExternal(url)) {
    return (
      <NextUIButton
        as="a"
        href={url}
        target="_blank"
        rel="noreferrer"
        color={color}
        variant={variant}
        isDisabled={disabled}
        fullWidth={useContainerWidth}
        startContent={icon}
        title={helpText}
      >
        {label}
      </NextUIButton>
    );
  }

  return (
    <NextUIButton
      as={Link}
      // @ts-expect-error TanStack Router Link prop passthrough
      to={url}
      color={color}
      variant={variant}
      isDisabled={disabled}
      fullWidth={useContainerWidth}
      startContent={icon}
      title={helpText}
    >
      {label}
    </NextUIButton>
  );
}
