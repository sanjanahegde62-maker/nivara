import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
import { BsCheckCircleFill } from 'react-icons/bs';
import { cn } from '../../lib/utils';

export type ButtonStatus = 'idle' | 'loading' | 'success' | 'saved';
export type Size = 'xs' | 'sm' | 'md' | 'lg';

const SIZE_CONFIG = {
  xs: {
    height: 40,
    circleWidth: 40,
    idleWidth: 96,
    savedWidth: 112,
    text: 'text-sm font-semibold',
    icon: 'text-lg',
    spinner: 'w-5 h-5',
    gap: 'gap-1.5',
    padding: 'px-3',
  },
  sm: {
    height: 52,
    circleWidth: 52,
    idleWidth: 108,
    savedWidth: 128,
    text: 'text-[18px]',
    icon: 'text-2xl',
    spinner: 'w-7 h-7',
    gap: 'gap-2',
    padding: 'px-4',
  },
  md: {
    height: 56,
    circleWidth: 56,
    idleWidth: 120,
    savedWidth: 140,
    text: 'text-[20px]',
    icon: 'text-3xl',
    spinner: 'w-8 h-8',
    gap: 'gap-3',
    padding: 'px-5',
  },
  lg: {
    height: 68,
    circleWidth: 68,
    idleWidth: 144,
    savedWidth: 168,
    text: 'text-[22px]',
    icon: 'text-[28px]',
    spinner: 'w-9 h-9',
    gap: 'gap-4',
    padding: 'px-5',
  },
};

function useTheme() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window === 'undefined') return 'light';
    if (document.documentElement.classList.contains('dark')) return 'dark';
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
    return 'light';
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const updateTheme = () => {
      const isDark = document.documentElement.classList.contains('dark') || media.matches;
      setTheme(isDark ? 'dark' : 'light');
    };
    media.addEventListener?.('change', updateTheme);
    const observer = new MutationObserver(updateTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => {
      media.removeEventListener?.('change', updateTheme);
      observer.disconnect();
    };
  }, []);

  return { theme };
}

export interface SaveToggleProps {
  size?: Size;
  idleText?: string;
  savedText?: string;
  loadingDuration?: number;
  successDuration?: number;
  status?: ButtonStatus;
  onStatusChange?: (status: ButtonStatus) => void;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void | Promise<void>;
  disabled?: boolean;
  type?: 'button' | 'submit' | 'reset';
  className?: string;
  buttonClassName?: string;
  title?: string;
}

export const SaveToggle: React.FC<SaveToggleProps> = ({
  size = 'md',
  idleText = 'Save',
  savedText = 'Saved',
  loadingDuration = 1000,
  successDuration = 800,
  status: controlledStatus,
  onStatusChange,
  onClick,
  disabled = false,
  type = 'submit',
  className = '',
  buttonClassName = '',
  title,
}) => {
  const [internalStatus, setInternalStatus] = useState<ButtonStatus>('idle');
  const isControlled = controlledStatus !== undefined;
  const status = isControlled ? controlledStatus : internalStatus;
  const { theme } = useTheme();

  const cfg = SIZE_CONFIG[size] ?? SIZE_CONFIG.md;

  // Ensure stable width accommodates longer custom idleText or savedText
  const textCharEstimate = Math.max(idleText.length, savedText.length) * 9 + (size === 'lg' ? 64 : 48);
  const stableWidth = Math.max(cfg.idleWidth, cfg.savedWidth, textCharEstimate);

  // Handle transition from success -> saved
  useEffect(() => {
    if (status === 'success') {
      const timer = setTimeout(() => {
        if (!isControlled) {
          setInternalStatus('saved');
        }
        onStatusChange?.('saved');
      }, successDuration);
      return () => clearTimeout(timer);
    }
  }, [status, isControlled, successDuration, onStatusChange]);

  const handleClick = async (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled || status === 'loading' || status === 'success') {
      e.preventDefault();
      return;
    }

    if (onClick) {
      const result = onClick(e);
      if (result && typeof (result as Promise<void>).then === 'function') {
        if (!isControlled) setInternalStatus('loading');
        onStatusChange?.('loading');
        try {
          await result;
          if (!isControlled) setInternalStatus('success');
          onStatusChange?.('success');
        } catch {
          if (!isControlled) setInternalStatus('idle');
          onStatusChange?.('idle');
        }
        return;
      }
    }

    if (status === 'idle') {
      if (!isControlled) {
        setInternalStatus('loading');
        setTimeout(() => {
          setInternalStatus('success');
        }, loadingDuration);
      }
    } else if (status === 'saved') {
      if (!isControlled) {
        setInternalStatus('idle');
      }
      onStatusChange?.('idle');
    }
  };

  const isCircle = status === 'loading' || status === 'success';

  const getBackgroundColor = () => {
    if (status === 'loading' || status === 'success') {
      return theme === 'dark' ? '#ffffff' : '#18181b';
    }
    if (status === 'saved') {
      return theme === 'dark' ? '#27272a' : '#ffffff';
    }
    return theme === 'dark' ? '#27272a' : '#E8E7E0';
  };

  const getBorderColor = () => {
    if (status === 'saved') {
      return theme === 'dark' ? '#ffffff10' : '#00000030';
    }
    return 'transparent';
  };

  const getCheckColor = () => {
    if (status === 'success') {
      return theme === 'dark' ? '#27272a' : '#ffffff';
    }
    return theme === 'dark' ? '#a1a1aa' : '#27272a';
  };

  return (
    <div className={cn('inline-flex items-center justify-center', className)}>
      <MotionConfig
        transition={{
          type: 'spring',
          stiffness: 400,
          damping: 30,
          mass: 1,
        }}
      >
        <motion.button
          type={type}
          disabled={disabled || status === 'loading' || status === 'success'}
          onClick={handleClick}
          title={title}
          initial={false}
          animate={{
            width: isCircle ? cfg.circleWidth : stableWidth,
            height: cfg.height,
            backgroundColor: getBackgroundColor(),
          }}
          style={{
            borderWidth: status === 'saved' ? '2px' : '0',
            borderColor: getBorderColor(),
          }}
          transition={{
            type: 'spring',
            stiffness: 200,
            damping: 15,
            mass: 1.2,
            backgroundColor: {
              duration: 0.2,
            },
          }}
          className={cn(
            'relative z-0 flex cursor-pointer items-center justify-center overflow-hidden rounded-full select-none focus:outline-none active:scale-[0.97]',
            'disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100',
            buttonClassName,
          )}
        >
          <AnimatePresence mode="popLayout">
            {status === 'idle' && (
              <motion.span
                key="idle"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15, x: -20 }}
                className={cn(
                  'absolute inset-0 flex items-center justify-center font-bold tracking-tight text-[#2C2A26] dark:text-zinc-200',
                  cfg.text,
                )}
              >
                {idleText}
              </motion.span>
            )}

            {status === 'loading' && (
              <motion.div
                key="loading"
                initial={{ opacity: 0, scale: 0.8, filter: 'blur(4px)' }}
                animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
                exit={{ opacity: 0, scale: 0.8, filter: 'blur(4px)' }}
                className="absolute inset-0 flex items-center justify-center"
              >
                <motion.svg
                  viewBox="0 0 26 26"
                  className={cfg.spinner}
                  animate={{ rotate: 360 }}
                  transition={{
                    repeat: Infinity,
                    duration: 0.7,
                    ease: 'linear',
                  }}
                >
                  <circle
                    cx="13"
                    cy="13"
                    r="10"
                    stroke={theme === 'dark' ? '#52525b' : '#D0CCC6'}
                    strokeWidth="3"
                    fill="none"
                  />
                  <path
                    d="M13 3 A10 10 0 0 1 23 13"
                    stroke={theme === 'dark' ? '#a1a1aa' : 'white'}
                    strokeWidth="3"
                    strokeLinecap="round"
                    fill="none"
                  />
                </motion.svg>
              </motion.div>
            )}

            {(status === 'success' || status === 'saved') && (
              <motion.div
                key="check-state"
                layout
                initial={
                  status === 'success'
                    ? { opacity: 0, scale: 0.5, filter: 'blur(4px)' }
                    : { opacity: 1 }
                }
                animate={
                  status === 'success'
                    ? { opacity: 1, scale: 1.15, filter: 'blur(0px)' }
                    : { opacity: 1, scale: 1, y: 0 }
                }
                exit={{ opacity: 0, y: 15, filter: 'blur(4px)' }}
                className={cn(
                  'absolute inset-0 flex items-center justify-center',
                  status === 'saved' ? `${cfg.gap} ${cfg.padding}` : '',
                )}
              >
                <motion.div
                  layout
                  animate={{
                    color: getCheckColor(),
                  }}
                >
                  <BsCheckCircleFill className={cn(cfg.icon, 'z-20')} />
                </motion.div>

                <AnimatePresence mode="popLayout">
                  {status === 'saved' && (
                    <motion.span
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ delay: 0.1 }}
                      className={cn(
                        'font-bold tracking-tight whitespace-nowrap z-20 text-zinc-900 dark:text-zinc-400',
                        cfg.text,
                      )}
                    >
                      {savedText}
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.button>
      </MotionConfig>
    </div>
  );
};

export default SaveToggle;
