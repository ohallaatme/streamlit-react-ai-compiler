// compiler/registry/templates/connections/LoginButton.tsx
// Template for: st.login
// Skill: skill-connections
// FSD Layer: shared/auth
// React Target: Snowflake OAuth PKCE redirect button + Zustand auth slice
//
// Generation rules:
//   1. Reads OAuth client ID + account from secrets (VITE_SNOWFLAKE_CLIENT_ID,
//      VITE_SNOWFLAKE_ACCOUNT).
//   2. Initiates PKCE flow via useAuthStore.login(). The store generates the
//      code verifier, stores it in sessionStorage, and redirects to Snowflake.
//   3. Button is hidden when already authenticated — the compiler swaps it out
//      for <UserInfo /> + <LogoutButton /> in that case.

import type { FC } from 'react';
import { Button } from '@nextui-org/react';
import { useAuthStore } from '@/shared/store/authStore';

export interface LoginButtonProps {
  /** Visible label. Defaults to "Sign in with Snowflake". */
  label?: string;
  /** NextUI color variant. Defaults to "primary". */
  color?: 'default' | 'primary' | 'secondary' | 'success' | 'warning' | 'danger';
  /** Optional icon node rendered to the left of the label. */
  startIcon?: React.ReactNode;
  /** Tailwind className passthrough. */
  className?: string;
  /** Test hook. */
  'data-testid'?: string;
}

/**
 * Renders a Snowflake OAuth login button.
 * Returns null when the user is already authenticated so this component is
 * safe to mount in any header/nav slot unconditionally.
 */
export const LoginButton: FC<LoginButtonProps> = ({
  label = 'Sign in with Snowflake',
  color = 'primary',
  startIcon,
  className,
  'data-testid': testId = 'login-button',
}) => {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const login = useAuthStore((s) => s.login);

  if (isAuthenticated) return null;

  return (
    <Button
      color={color}
      onPress={login}
      startContent={startIcon}
      className={className}
      data-testid={testId}
    >
      {label}
    </Button>
  );
};

export default LoginButton;
