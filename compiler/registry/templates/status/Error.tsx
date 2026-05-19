// Template for: st.error
// Skill: skill-status
// FSD Layer: widgets
// React Target: Sonner toast.error() (transient) OR NextUI Alert[danger] (persistent)

import React from 'react';
import { toast } from 'sonner';
import { Alert } from '@nextui-org/react';

interface ErrorProps {
  // TODO: message from st.error(body) first positional argument
  message: string;
  // TODO: persistent set by compiler: true when inside st.form or repeated loop
  persistent?: boolean;
  icon?: string;
}

/** Transient error: call imperatively in an event handler. */
export function showError({ message, icon }: Omit<ErrorProps, 'persistent'>) {
  toast.error(message, { icon });
}

/** Persistent error: render as JSX inside a form or view. */
export function ErrorAlert({ message, icon }: Omit<ErrorProps, 'persistent'>) {
  return (
    <Alert
      color="danger"
      title={message}
      variant="flat"
      startContent={icon ? <span>{icon}</span> : undefined}
      className="my-2"
    />
  );
}

/** Unified component — compiler sets persistent prop statically. */
export function ErrorStatus({ message, persistent = false, icon }: ErrorProps) {
  if (!persistent) {
    React.useEffect(() => { showError({ message, icon }); }, []);
    return null;
  }
  return <ErrorAlert message={message} icon={icon} />;
}
