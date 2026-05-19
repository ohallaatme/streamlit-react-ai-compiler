// Template for: st.info
// Skill: skill-status
// FSD Layer: widgets
// React Target: Sonner toast.info() (transient) OR NextUI Alert[primary] (persistent)

import React from 'react';
import { toast } from 'sonner';
import { Alert } from '@nextui-org/react';

interface InfoProps {
  // TODO: message from st.info(body) first positional argument
  message: string;
  // TODO: persistent set by compiler: true when inside st.form or repeated loop
  persistent?: boolean;
  icon?: string;
}

/** Transient info: call imperatively in an event handler. */
export function showInfo({ message, icon }: Omit<InfoProps, 'persistent'>) {
  toast.info(message, { icon });
}

/** Persistent info: render as JSX inside a form or view. */
export function InfoAlert({ message, icon }: Omit<InfoProps, 'persistent'>) {
  return (
    <Alert
      color="primary"
      title={message}
      variant="flat"
      startContent={icon ? <span>{icon}</span> : undefined}
      className="my-2"
    />
  );
}

/** Unified component — compiler sets persistent prop statically. */
export function Info({ message, persistent = false, icon }: InfoProps) {
  if (!persistent) {
    React.useEffect(() => { showInfo({ message, icon }); }, []);
    return null;
  }
  return <InfoAlert message={message} icon={icon} />;
}
