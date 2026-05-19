// Template for: st.dialog
// Skill: skill-layout
// FSD Layer: widgets
// React Target: NextUI Modal with useDisclosure hook

import React from 'react';
import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button,
  useDisclosure,
} from '@nextui-org/react';

interface DialogProps {
  // TODO: title from st.dialog(title) first positional argument
  title: string;
  children: React.ReactNode;
  // TODO: trigger label inferred from the button adjacent to st.dialog in source
  triggerLabel?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
  // TODO: onClose callback if the Streamlit source handles on_submit
  onClose?: () => void;
}

export function AppDialog({
  title,
  children,
  triggerLabel = 'Open',
  size = 'md',
  onClose,
}: DialogProps) {
  const { isOpen, onOpen, onOpenChange } = useDisclosure();

  function handleClose(closeModal: () => void) {
    onClose?.();
    closeModal();
  }

  return (
    <>
      {/* TODO: compiler replaces this Button with the actual trigger element */}
      <Button onPress={onOpen} variant="flat">
        {triggerLabel}
      </Button>

      <Modal
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        size={size}
        scrollBehavior="inside"
      >
        <ModalContent>
          {(closeModal) => (
            <>
              <ModalHeader className="text-lg font-semibold">{title}</ModalHeader>
              <ModalBody>{children}</ModalBody>
              <ModalFooter>
                <Button
                  variant="light"
                  onPress={() => handleClose(closeModal)}
                >
                  Close
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>
    </>
  );
}
