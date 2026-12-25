// A page someone else has open can be read, not changed. Its fields and
// buttons are off, so what's folded away needs something else to open it,
// and what can be dragged stays where it is.
import { createContext, useContext, type KeyboardEvent, type ReactNode } from "react";

const Locked = createContext(false);

/** Around what can only be read for now. <EditingLock> puts it there. */
export const LockedProvider = Locked.Provider;

/** Whether someone else has the page open, so that it can only be read. */
export const useIsLocked = () => useContext(Locked);

export interface OpenButtonProps {
  readonly isOpen: boolean;
  readonly onPress: () => void;
  readonly className: string;
  readonly children: ReactNode;
}

/** Opens and closes a row that's folded away. It works on a page that can only be read, too, where every real button is off. */
export function OpenButton({ isOpen, onPress, className, children }: OpenButtonProps) {
  if (!useIsLocked()) {
    return (
      <button type="button" aria-expanded={isOpen} onClick={onPress} className={`cursor-pointer ${className}`}>
        {children}
      </button>
    );
  }
  const pressed = (event: KeyboardEvent) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    onPress();
  };
  return (
    <div role="button" tabIndex={0} aria-expanded={isOpen} onClick={onPress} onKeyDown={pressed} className={`cursor-pointer ${className}`}>
      {children}
    </div>
  );
}
