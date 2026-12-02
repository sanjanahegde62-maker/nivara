import { useEffect, useRef, useState, type ReactNode } from 'react';
import clsx from 'clsx';

interface ScrollRevealProps {
  children: ReactNode;
  className?: string;
  delayMs?: number;
}

/**
 * Subtle scroll-triggered entrance reveal using IntersectionObserver.
 * Clears transform / will-change after reveal so fixed-position modals inside children
 * are never trapped in a transformed containing block.
 */
export function ScrollReveal({ children, className, delayMs = 0 }: ScrollRevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(() => {
    if (typeof window === 'undefined') return true;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [settled, setSettled] = useState(visible);

  useEffect(() => {
    if (visible) return;
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -24px 0px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [visible]);

  useEffect(() => {
    if (!visible || settled) return;
    const timer = window.setTimeout(() => setSettled(true), 520 + delayMs);
    return () => window.clearTimeout(timer);
  }, [visible, settled, delayMs]);

  return (
    <div
      ref={ref}
      style={delayMs > 0 && !settled ? { transitionDelay: `${delayMs}ms` } : undefined}
      className={clsx(
        settled
          ? 'opacity-100'
          : 'transition-all duration-500 ease-out will-change-[opacity,transform]',
        !settled && (visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'),
        className
      )}
    >
      {children}
    </div>
  );
}

export default ScrollReveal;
