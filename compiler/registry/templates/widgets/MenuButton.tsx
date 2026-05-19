// compiler/registry/templates/widgets/MenuButton.tsx
// Template for: st.menu_button
// Skill: skill-widgets
// FSD Layer: shared/ui
// React Target: NextUI Dropdown + Button trigger

import {
  Dropdown,
  DropdownTrigger,
  DropdownMenu,
  DropdownItem,
  Button as NextUIButton,
} from '@nextui-org/react';
import type { StreamlitButtonType } from './Button';

export interface MenuOption {
  key: string;
  label: string;
  onSelect?: () => void;
  icon?: React.ReactNode;
  description?: string;
  disabled?: boolean;
}

export interface MenuButtonProps {
  label: string;
  options: MenuOption[];
  type?: StreamlitButtonType;
  disabled?: boolean;
  helpText?: string;
  useContainerWidth?: boolean;
}

export function MenuButton({
  label,
  options,
  type = 'secondary',
  disabled,
  helpText,
  useContainerWidth,
}: MenuButtonProps) {
  const variant = type === 'primary' ? 'solid' : type === 'tertiary' ? 'light' : 'bordered';
  const color = type === 'primary' ? 'primary' : 'default';

  return (
    <Dropdown>
      <DropdownTrigger>
        <NextUIButton
          color={color}
          variant={variant}
          isDisabled={disabled}
          fullWidth={useContainerWidth}
          title={helpText}
        >
          {label}
        </NextUIButton>
      </DropdownTrigger>
      <DropdownMenu
        aria-label={label}
        onAction={(key) => {
          options.find((o) => o.key === String(key))?.onSelect?.();
        }}
        disabledKeys={options.filter((o) => o.disabled).map((o) => o.key)}
      >
        {options.map((opt) => (
          <DropdownItem
            key={opt.key}
            startContent={opt.icon}
            description={opt.description}
          >
            {opt.label}
          </DropdownItem>
        ))}
      </DropdownMenu>
    </Dropdown>
  );
}
