import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react';
import { AnimatePresence, motion, type Transition } from 'motion/react';
import { X } from 'lucide-react';
import clsx from 'clsx';

interface DialogContextValue {
  open: boolean;
  setOpen: (next: boolean) => void;
  titleId: string;
  descriptionId: string;
}

const DialogContext = createContext<DialogContextValue | null>(null);

function useDialogContext() {
  const ctx = useContext(DialogContext);
  if (!ctx) {
    throw new Error('Dialog subcomponents must be used within <Dialog>');
  }
  return ctx;
}

export interface DialogProps {
  children: ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function Dialog({ children, open, defaultOpen = false, onOpenChange }: DialogProps) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isControlled = open !== undefined;
  const isOpen = isControlled ? open : internalOpen;
  const titleId = useId();
  const descriptionId = useId();

  const setOpen = useCallback(
    (next: boolean) => {
      if (!isControlled) setInternalOpen(next);
      onOpenChange?.(next);
    },
    [isControlled, onOpenChange]
  );

  return (
    <DialogContext.Provider value={{ open: isOpen, setOpen, titleId, descriptionId }}>
      {children}
    </DialogContext.Provider>
  );
}

export function DialogTrigger({
  children,
  className,
  onClick,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  const { setOpen } = useDialogContext();
  return (
    <button
      type="button"
      onClick={(e) => {
        onClick?.(e);
        setOpen(true);
      }}
      className={clsx(
        'inline-flex items-center justify-center rounded-lg text-sm font-medium transition-colors',
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export interface DialogContentProps {
  children: ReactNode;
  className?: string;
  transition?: Transition;
  disableBackdropClose?: boolean;
}

export function DialogContent({
  children,
  className,
  transition = { type: 'spring', bounce: 0.12, duration: 0.28 },
  disableBackdropClose = false,
}: DialogContentProps) {
  const { open, setOpen, titleId, descriptionId } = useDialogContext();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !disableBackdropClose) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, setOpen, disableBackdropClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          data-lenis-prevent
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4 sm:items-center"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => {
              if (!disableBackdropClose) setOpen(false);
            }}
            className="fixed inset-0 bg-[#172F3B]/45 backdrop-blur-sm dark:bg-black/65"
            aria-hidden="true"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
            data-lenis-prevent
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={transition}
            className={clsx(
              'relative z-10 my-4 max-h-[92vh] w-full overflow-y-auto rounded-2xl border border-[#e5e3dc] bg-white p-6 shadow-2xl dark:border-[#2c313d] dark:bg-[#181b22]',
              className
            )}
          >
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function DialogHeader({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={clsx('flex flex-col space-y-1.5', className)}>{children}</div>;
}

export function DialogTitle({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const { titleId } = useDialogContext();
  return (
    <h2
      id={titleId}
      className={clsx('font-display text-xl font-semibold text-[#172F3B] dark:text-[#f4f4f6]', className)}
    >
      {children}
    </h2>
  );
}

export function DialogDescription({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const { descriptionId } = useDialogContext();
  return (
    <p
      id={descriptionId}
      className={clsx('text-xs text-[#68777a] dark:text-[#b4bac5]', className)}
    >
      {children}
    </p>
  );
}

export function DialogClose({
  className,
  onClick,
  disabled,
  'aria-label': ariaLabel = 'Close dialog',
}: {
  className?: string;
  onClick?: () => void;
  disabled?: boolean;
  'aria-label'?: string;
}) {
  const { setOpen } = useDialogContext();
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={ariaLabel}
      onClick={() => {
        onClick?.();
        setOpen(false);
      }}
      className={clsx(
        'absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-[#7c8988] transition hover:bg-[#F6F4EE] hover:text-[#172F3B] disabled:opacity-50 dark:text-[#b4bac5] dark:hover:bg-[#242934] dark:hover:text-white',
        className
      )}
    >
      <X size={17} />
    </button>
  );
}
