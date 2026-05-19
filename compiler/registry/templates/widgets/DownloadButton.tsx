// compiler/registry/templates/widgets/DownloadButton.tsx
// Template for: st.download_button
// Skill: skill-widgets
// FSD Layer: shared/ui
// React Target: NextUI Button + Blob download

import { Button as NextUIButton } from '@nextui-org/react';
import { useCallback } from 'react';
import type { StreamlitButtonType } from './Button';

export interface DownloadButtonProps {
  label: string;
  data: BlobPart | (() => BlobPart | Promise<BlobPart>);
  fileName: string;
  mime?: string;
  type?: StreamlitButtonType;
  disabled?: boolean;
  helpText?: string;
  useContainerWidth?: boolean;
}

export function DownloadButton({
  label,
  data,
  fileName,
  mime = 'application/octet-stream',
  type = 'secondary',
  disabled,
  helpText,
  useContainerWidth,
}: DownloadButtonProps) {
  const onPress = useCallback(async () => {
    const payload = typeof data === 'function' ? await data() : data;
    const blob = new Blob([payload], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: fileName });
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }, [data, fileName, mime]);

  const variant = type === 'primary' ? 'solid' : type === 'tertiary' ? 'light' : 'bordered';
  const color = type === 'primary' ? 'primary' : 'default';

  return (
    <NextUIButton
      color={color}
      variant={variant}
      isDisabled={disabled}
      fullWidth={useContainerWidth}
      onPress={onPress}
      title={helpText}
    >
      {label}
    </NextUIButton>
  );
}
