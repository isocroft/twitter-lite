import { Dialog } from '@base-ui/react/dialog';

import type { ReactNode } from 'react';

type ModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  size?: 'small' | 'medium';
};

/**
 * @INFO: Accessible modal dialog (Base UI Dialog: focus trap, Escape/backdrop to close, labelled by its title,
 * focus returns to the trigger). The rest of the app only uses this wrapper, so the UI library can be swapped here.
 */
export function Modal({ open, onOpenChange, title, description, children, size = 'medium' }: ModalProps) {
  return (
    <Dialog.Root open={open} onOpenChange={(nextOpen: boolean) => onOpenChange(nextOpen)}>
      <Dialog.Portal>
        <Dialog.Backdrop className="modal-backdrop" />
        <Dialog.Popup className="modal-popup" data-size={size}>
          <div className="modal-header">
            <Dialog.Title className="modal-title">{title}</Dialog.Title>
            <Dialog.Close className="icon-button modal-close" aria-label="Close dialog">
              <span aria-hidden="true">&times;</span>
            </Dialog.Close>
          </div>
          {description ? <Dialog.Description className="modal-description">{description}</Dialog.Description> : null}
          <div className="modal-body">{children}</div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
