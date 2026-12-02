import {
  Children,
  cloneElement,
  useEffect,
  useId,
  useState,
  type ReactElement,
} from 'react';
import { AnimatePresence, motion, type Transition } from 'motion/react';
import clsx from 'clsx';

export interface AnimatedBackgroundProps {
  children:
    | ReactElement<{ 'data-id': string }>[]
    | ReactElement<{ 'data-id': string }>;
  defaultValue?: string;
  value?: string;
  onValueChange?: (newActiveId: string | null) => void;
  className?: string;
  transition?: Transition;
  enableHover?: boolean;
}

export function AnimatedBackground({
  children,
  defaultValue,
  value,
  onValueChange,
  className,
  transition,
  enableHover = false,
}: AnimatedBackgroundProps) {
  const [internalActiveId, setInternalActiveId] = useState<string | null>(
    value ?? defaultValue ?? null
  );
  const uniqueId = useId();
  const activeId = value !== undefined ? value : internalActiveId;

  const handleSetActiveId = (id: string | null) => {
    setInternalActiveId(id);
    onValueChange?.(id);
  };

  useEffect(() => {
    if (value !== undefined) {
      setInternalActiveId(value);
    } else if (defaultValue !== undefined) {
      setInternalActiveId(defaultValue);
    }
  }, [value, defaultValue]);

  return Children.map(children, (child, index) => {
    const id = child.props['data-id'];
    const childProps = child.props as Record<string, unknown>;
    const existingClassName = typeof childProps.className === 'string' ? childProps.className : '';
    const existingOnClick = childProps.onClick as ((e: unknown) => void) | undefined;

    const interactionProps = enableHover
      ? {
          onMouseEnter: () => handleSetActiveId(id),
          onMouseLeave: () => handleSetActiveId(value ?? defaultValue ?? null),
        }
      : {
          onClick: (e: unknown) => {
            existingOnClick?.(e);
            handleSetActiveId(id);
          },
        };

    const isActive = activeId === id;

    return cloneElement(
      child as ReactElement<Record<string, unknown>>,
      {
        key: index,
        className: clsx('relative inline-flex items-center justify-center', existingClassName),
        'data-checked': isActive ? 'true' : 'false',
        ...(enableHover && existingOnClick ? { onClick: existingOnClick } : {}),
        ...interactionProps,
      },
      <>
        <AnimatePresence initial={false}>
          {isActive && (
            <motion.div
              layoutId={`background-${uniqueId}`}
              className={clsx('absolute inset-0', className)}
              transition={transition}
              initial={{ opacity: value || defaultValue ? 1 : 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            />
          )}
        </AnimatePresence>
        <span className="relative z-10">{childProps.children as React.ReactNode}</span>
      </>
    );
  });
}

export default AnimatedBackground;
