// compiler/registry/templates/connections/LogoutButton.tsx
// Template for: st.logout
// Skill: skill-connections
// FSD Layer: shared/auth
// React Target: Clears Zustand auth slice and redirects to "/"
//
// Generation rules:
//   1. Calls useAuthStore.logout() which clears persisted state and redirects.
//   2. Optionally invalidates TanStack Query cache via the QueryClient so no
//      authenticated data leaks across user sessions in the same tab.
//   3. Hidden when not authenticated.

import type { FC } from 'react';
import { Button } from '@nextui-org/react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/shared/store/authStore';

export interface LogoutButtonProps {
  /** Visible label. Defaults to "Sign out". */
  label?: string;
  /** NextUI color variant. Defaults to "default". */
  color?: 'default' | 'primary' | 'secondary' | 'success' | 'warning' | 'danger';
  /** NextUI button variant. Defaults to "bordered". */
  variant?: 'solid' | 'bordered' | 'light' | 'flat' | 'faded' | 'shadow' | 'ghost';
  /** If true, also clears the entire TanStack Query cache on logout. */
  clearQueryCache?: boolean;
  /** Tailwind className passthrough. */
  className?: string;
  /** Test hook. */
  'data-testid'?: string;
}

export const LogoutButton: FC<LogoutButtonProps> = ({
  label = 'Sign out',
  color = 'default',
  variant = 'bordered',
  clearQueryCache = true,
  className,
  'data-testid': testId = 'logout-button',
}) => {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const logout = useAuthStore((s) => s.logout);
  const queryClient = useQueryClient();

  if (!isAuthenticated) return null;

  const handlePress = () => {
    if (clearQueryCache) {
      queryClient.clear();
    }
    logout();
  };

  return (
    <Button
      color={color}
      variant={variant}
      onPress={handlePress}
      className={className}
      data-testid={testId}
    >
      {label}
    </Button>
  );
};

export default LogoutButton;
