// Template for: st.success
// Skill: skill-status
// FSD Layer: widgets
// React Target: Sonner toast.success() (transient) OR NextUI Alert[success] (persistent)
// Decision: persistent=false → Sonner; persistent=true → Alert card

import React from 'react';
import { toast } from 'sonner';
import { Alert } from '@nextui-org/react';

interface SuccessProps {
  // TODO: message from st.success(body) first positional argument
  message: string;
  // TODO: persistent set by compiler: true when inside st.form or repeated loop
  persistent?: boolean;
  icon?: string;
}

/**
 * Transient success: call imperatively (not as JSX) in an event handler.
 *   showSuccess({ message: 'Saved!' });
 */
export function showSuccess({ message, icon }: Omit<SuccessProps, 'persistent'>) {
  toast.success(message, { icon });
}

/**
 * Persistent success: render as JSX inside a form or view.
 *   <SuccessAlert message="Data loaded" />
 */
export function SuccessAlert({ message, icon }: Omit<SuccessProps, 'persistent'>) {
  return (
    <Alert
      color="success"
      title={message}
      variant="flat"
      startContent={icon ? <span>{icon}</span> : undefined}
      className="my-2"
    />
  );
}

/**
 * Unified component — compiler sets persistent prop statically.
 * At runtime this is equivalent to a direct call to showSuccess or SuccessAlert.
 */
export function Success({ message, persistent = false, icon }: SuccessProps) {
  if (!persistent) {
    // Side-effect on mount — transient notification
    React.useEffect(() => { showSuccess({ message, icon }); }, []);
    return null;
  }
  return <SuccessAlert message={message} icon={icon} />;
}
