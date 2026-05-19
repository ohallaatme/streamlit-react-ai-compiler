// Template for: st.warning
// Skill: skill-status
// FSD Layer: widgets
// React Target: Sonner toast.warning() (transient) OR NextUI Alert[warning] (persistent)

import React from 'react';
import { toast } from 'sonner';
import { Alert } from '@nextui-org/react';

interface WarningProps {
  // TODO: message from st.warning(body) first positional argument
  message: string;
  // TODO: persistent set by compiler: true when inside st.form or repeated loop
  persistent?: boolean;
  icon?: string;
}

/** Transient warning: call imperatively in an event handler. */
export function showWarning({ message, icon }: Omit<WarningProps, 'persistent'>) {
  toast.warning(message, { icon });
}

/** Persistent warning: render as JSX inside a form or view. */
export function WarningAlert({ message, icon }: Omit<WarningProps, 'persistent'>) {
  return (
    <Alert
      color="warning"
      title={message}
      variant="flat"
      startContent={icon ? <span>{icon}</span> : undefined}
      className="my-2"
    />
  );
}

/** Unified component — compiler sets persistent prop statically. */
export function Warning({ message, persistent = false, icon }: WarningProps) {
  if (!persistent) {
    React.useEffect(() => { showWarning({ message, icon }); }, []);
    return null;
  }
  return <WarningAlert message={message} icon={icon} />;
}
