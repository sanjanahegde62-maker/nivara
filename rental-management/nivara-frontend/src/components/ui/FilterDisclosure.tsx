import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
import { Check, Filter } from 'lucide-react';
import clsx from 'clsx';

export interface FilterItem {
  id: string;
  label: string;
  icon?: React.ComponentType<{ className?: string; size?: number | string }>;
  description?: string;
  count?: number;
}

export interface FilterDisclosureProps {
  items: FilterItem[];
  activeId?: string;
  onChange?: (id: string) => void;
  title?: string;
  className?: string;
  label?: string;
}

const SPRING = {
  type: 'spring' as const,
  stiffness: 280,
  damping: 24,
  mass: 0.9,
};

export const FilterDisclosure: React.FC<FilterDisclosureProps> = ({
  items,
  activeId,
  onChange,
  title = 'Filter by',
  className = '',
  label,
}) => {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(activeId || items[0]?.id || '');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (activeId !== undefined) {
      setActive(activeId);
    }
  }, [activeId]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const activeItem = items.find((i) => i.id === active) || items[0];
  const ActiveIcon = activeItem?.icon || Filter;

  const handleSelect = (id: string) => {
    setActive(id);
    onChange?.(id);
    setTimeout(() => setOpen(false), 200);
  };

  return (
    <div className={clsx('relative inline-flex items-center', className)} ref={containerRef}>
      <MotionConfig
        transition={{
          type: 'spring',
          bounce: 0.2,
          duration: 0.45,
        }}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          {open ? (
            <motion.div
              key="open-menu"
              layoutId="filter-disclosure-panel"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.1 } }}
              style={{ transformOrigin: 'top right', borderRadius: 20 }}
              className="absolute right-0 top-0 z-50 flex w-[280px] sm:w-[320px] flex-col gap-1 overflow-hidden rounded-2xl border-[1.5px] border-[#e5e3dc] bg-white p-2.5 shadow-2xl ring-1 ring-black/5"
            >
              {title && (
                <div className="flex items-center justify-between border-b border-[#eeece6] px-3 pb-2 pt-1 text-[11px] font-semibold uppercase tracking-wider text-[#738080]">
                  <span>{title}</span>
                  {activeItem && (
                    <span className="font-medium normal-case text-[#526b5a]">
                      Active: {activeItem.label}
                    </span>
                  )}
                </div>
              )}

              <div data-lenis-prevent className="max-h-[340px] overflow-y-auto space-y-1 pt-1">
                {items.map((item, index) => {
                  const Icon = item.icon;
                  const selected = active === item.id;

                  return (
                    <motion.button
                      key={item.id}
                      type="button"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      onClick={() => handleSelect(item.id)}
                      whileTap={{ scale: 0.98 }}
                      transition={{ ...SPRING, delay: index * 0.03 }}
                      className={clsx(
                        'flex w-full cursor-pointer items-center justify-between rounded-xl px-3.5 py-2.5 text-left transition-colors',
                        selected
                          ? 'bg-[#f4f7f2] text-[#172F3B]'
                          : 'text-[#344e56] hover:bg-[#FAF9F5] hover:text-[#172F3B]'
                      )}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        {Icon && (
                          <span
                            className={clsx(
                              'shrink-0 transition-colors',
                              selected ? 'text-[#526b4d]' : 'text-[#8c9794]'
                            )}
                          >
                            <Icon size={18} />
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs sm:text-sm font-semibold tracking-tight">
                            {item.label}
                          </p>
                          {item.description && (
                            <p className="mt-0.5 truncate text-[11px] text-[#738080]">
                              {item.description}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 ml-3">
                        {item.count !== undefined && (
                          <span className="rounded-full bg-[#eeece6] px-2 py-0.5 text-[10px] font-semibold text-[#52666b]">
                            {item.count}
                          </span>
                        )}
                        <motion.div
                          animate={{
                            backgroundColor: selected ? '#31C051' : 'rgba(0,0,0,0)',
                            borderColor: selected ? '#31C051' : '#c9d1c7',
                          }}
                          className={clsx(
                            'flex h-[22px] w-[22px] items-center justify-center rounded-full border-[2px] transition-colors',
                            selected ? 'border-[#31C051]' : 'border-[#c9d1c7]'
                          )}
                        >
                          <motion.div
                            animate={{
                              scale: selected ? 1 : 0,
                              opacity: selected ? 1 : 0,
                            }}
                            transition={{
                              type: 'spring',
                              stiffness: 520,
                              damping: 30,
                            }}
                          >
                            <Check size={13} className="text-white" strokeWidth={3} />
                          </motion.div>
                        </motion.div>
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </motion.div>
          ) : (
            <div key="close-trigger" className="flex items-center">
              <motion.button
                layoutId="filter-disclosure-panel"
                type="button"
                onClick={() => setOpen(true)}
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                aria-label={label || 'Open filter menu'}
                className="inline-flex h-10 items-center gap-2 rounded-full border border-[#d9ded9] bg-white px-3.5 text-xs font-semibold text-[#172F3B] shadow-xs transition hover:border-[#a8b5a5] hover:bg-[#faf9f5]"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#edf0e9] text-[#526b4d]">
                  <ActiveIcon size={14} />
                </span>
                <span className="max-w-[120px] truncate">{activeItem?.label || 'Filter'}</span>
              </motion.button>
            </div>
          )}
        </AnimatePresence>
      </MotionConfig>
    </div>
  );
};

export default FilterDisclosure;
