import modalStyles from "./modal.module.css";
import * as Dialog from "@radix-ui/react-dialog";
import type { ReactNode, RefObject } from "react";

export function Modal({
  open,
  onOpenChange,
  title,
  className,
  children,
  returnFocus,
  description,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  className: string;
  children: ReactNode;
  returnFocus: RefObject<HTMLButtonElement | null>;
  description?: string;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={modalStyles.dialogMask} />
        <Dialog.Content
          className={`${modalStyles.dialog} ${className}`}
          {...(!description ? { "aria-describedby": undefined } : {})}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            returnFocus.current?.focus();
          }}
        >
          <div className={modalStyles.heading}>
            <Dialog.Title asChild>
              <h1>{title}</h1>
            </Dialog.Title>
            <Dialog.Close asChild>
              <button type="button" aria-label="Закрыть">
                ×
              </button>
            </Dialog.Close>
          </div>
          {description && (
            <Dialog.Description>{description}</Dialog.Description>
          )}
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
