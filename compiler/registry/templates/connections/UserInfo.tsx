// compiler/registry/templates/connections/UserInfo.tsx
// Template for: st.user
// Skill: skill-connections
// FSD Layer: shared/auth
// React Target: Zustand auth selector → NextUI Avatar + name/email display
//
// Generation rules:
//   1. Reads SnowflakeUser from useAuthStore. The shape matches the Snowflake
//      OAuth userinfo claim (sub, email, name, roles).
//   2. Streamlit's `st.user.email`, `st.user.name`, `st.user.is_logged_in`
//      compile to selector reads from useAuthStore — the compiler replaces
//      those access patterns with the equivalent selector at the call site.
//   3. This component is the default render of `st.user` when used as a
//      standalone widget (e.g. `st.write(st.user)`).

import type { FC } from 'react';
import { Avatar } from '@nextui-org/react';
import { useAuthStore } from '@/shared/store/authStore';

export interface UserInfoProps {
  /** Layout density. Defaults to "comfortable". */
  density?: 'comfortable' | 'compact';
  /** Show user's email below their name. Defaults to true. */
  showEmail?: boolean;
  /** Show comma-separated Snowflake roles. Defaults to false. */
  showRoles?: boolean;
  /** Tailwind className passthrough. */
  className?: string;
  /** Test hook. */
  'data-testid'?: string;
}

export const UserInfo: FC<UserInfoProps> = ({
  density = 'comfortable',
  showEmail = true,
  showRoles = false,
  className,
  'data-testid': testId = 'user-info',
}) => {
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  if (!isAuthenticated || !user) {
    return (
      <div className={className} data-testid={testId}>
        <span className="text-sm text-default-500">Not signed in</span>
      </div>
    );
  }

  const gap = density === 'compact' ? 'gap-2' : 'gap-3';
  const avatarSize = density === 'compact' ? 'sm' : 'md';

  return (
    <div className={`flex items-center ${gap} ${className ?? ''}`} data-testid={testId}>
      <Avatar
        name={user.name}
        size={avatarSize}
        getInitials={(name) =>
          name
            .split(' ')
            .map((part) => part[0])
            .slice(0, 2)
            .join('')
            .toUpperCase()
        }
      />
      <div className="flex flex-col leading-tight">
        <span className="text-sm font-medium">{user.name}</span>
        {showEmail && <span className="text-xs text-default-500">{user.email}</span>}
        {showRoles && user.roles?.length > 0 && (
          <span className="text-xs text-default-400">{user.roles.join(', ')}</span>
        )}
      </div>
    </div>
  );
};

export default UserInfo;
