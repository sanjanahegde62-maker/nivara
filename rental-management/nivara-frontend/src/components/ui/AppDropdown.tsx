import React, { useEffect, useId, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import clsx from 'clsx';

export interface DropdownOption<T = string | number> {
  value: T;
  label: string;
  icon?: React.ComponentType<{ className?: string; size?: number | string; strokeWidth?: number | string }>;
  description?: string;
  disabled?: boolean;
  badge?: string;
}

export interface AppDropdownProps<T = string | number> {
  options: DropdownOption<T>[];
  value?: T | null;
  onChange?: (value: T) => void;
  placeholder?: string;
  label?: string;
  helperText?: string;
  error?: string;
  disabled?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  className?: string;
  triggerClassName?: string;
  menuClassName?: string;
  placement?: 'left' | 'right' | 'full';
  size?: 'sm' | 'md' | 'lg';
  variant?: 'standard' | 'filter' | 'pill' | 'minimal';
  icon?: React.ComponentType<{ className?: string; size?: number | string; strokeWidth?: number | string }>;
  showIndicator?: boolean;
  clearable?: boolean;
  onClear?: () => void;
  renderTrigger?: (selectedOption: DropdownOption<T> | undefined, isOpen: boolean) => React.ReactNode;
}

export default function AppDropdown<T = string | number>({
  options,
  value,
  onChange,
  placeholder = 'Select an option…',
  label,
  helperText,
  error,
  disabled = false,
  searchable = false,
  searchPlaceholder = 'Search…',
  className = '',
  triggerClassName = '',
  menuClassName = '',
  placement = 'full',
  size = 'md',
  variant = 'standard',
  icon: TriggerIcon,
  showIndicator = true,
  clearable = false,
  onClear,
  renderTrigger,
}: AppDropdownProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [focusedIndex, setFocusedIndex] = useState<number>(-1);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const listboxId = useId();
  const labelId = useId();

  const selectedOption = options.find((opt) => opt.value === value);

  // Check prefers-reduced-motion
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(media.matches);
    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    media.addEventListener?.('change', handler);
    return () => media.removeEventListener?.('change', handler);
  }, []);

  const filteredOptions = searchable && searchQuery.trim()
    ? options.filter((opt) =>
        opt.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (opt.description && opt.description.toLowerCase().includes(searchQuery.toLowerCase()))
      )
    : options;

  // Handle clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setSearchQuery('');
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  // Focus search input when opening if searchable
  useEffect(() => {
    if (isOpen && searchable && searchInputRef.current) {
      setTimeout(() => searchInputRef.current?.focus(), 50);
    }
  }, [isOpen, searchable]);

  // Sync focused index with selected option when opening
  useEffect(() => {
    if (isOpen) {
      const idx = filteredOptions.findIndex((opt) => opt.value === value);
      setFocusedIndex(idx >= 0 ? idx : 0);
    } else {
      setFocusedIndex(-1);
    }
  }, [isOpen, value, filteredOptions]);

  const handleSelect = (option: DropdownOption<T>) => {
    if (option.disabled) return;
    onChange?.(option.value);
    setIsOpen(false);
    setSearchQuery('');
    triggerRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;

    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setIsOpen(true);
      }
      return;
    }

    switch (e.key) {
      case 'Escape':
        e.preventDefault();
        setIsOpen(false);
        setSearchQuery('');
        triggerRef.current?.focus();
        break;
      case 'ArrowDown':
        e.preventDefault();
        setFocusedIndex((prev) => {
          let next = prev + 1;
          while (next < filteredOptions.length && filteredOptions[next]?.disabled) {
            next++;
          }
          return next < filteredOptions.length ? next : prev;
        });
        break;
      case 'ArrowUp':
        e.preventDefault();
        setFocusedIndex((prev) => {
          let prevIdx = prev - 1;
          while (prevIdx >= 0 && filteredOptions[prevIdx]?.disabled) {
            prevIdx--;
          }
          return prevIdx >= 0 ? prevIdx : prev;
        });
        break;
      case 'Enter':
      case ' ':
        // If searching and focused on input, allow space for typing
        if (searchable && document.activeElement === searchInputRef.current && e.key === ' ') {
          return;
        }
        e.preventDefault();
        if (focusedIndex >= 0 && focusedIndex < filteredOptions.length) {
          const opt = filteredOptions[focusedIndex];
          if (opt && !opt.disabled) {
            handleSelect(opt);
          }
        }
        break;
      case 'Home':
        e.preventDefault();
        setFocusedIndex(0);
        break;
      case 'End':
        e.preventDefault();
        setFocusedIndex(filteredOptions.length - 1);
        break;
      case 'Tab':
        setIsOpen(false);
        setSearchQuery('');
        break;
    }
  };

  const sizeClasses = {
    sm: 'h-9 px-3 text-xs',
    md: 'h-10 px-3.5 text-xs sm:text-sm',
    lg: 'h-12 px-4 text-sm sm:text-base',
  }[size];

  const placementClasses = {
    left: 'left-0',
    right: 'right-0',
    full: 'left-0 right-0',
  }[placement];

  const CurrentIcon = TriggerIcon || (selectedOption && selectedOption.icon ? selectedOption.icon : null);

  const springTransition = prefersReducedMotion
    ? { duration: 0.1 }
    : { type: 'spring' as const, stiffness: 320, damping: 25 };

  return (
    <div className={clsx('relative inline-block w-full text-left', className)} ref={containerRef} onKeyDown={handleKeyDown}>
      {label && (
        <label id={labelId} className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#73827d]">
          {label}
        </label>
      )}

      {renderTrigger ? (
        <div onClick={() => !disabled && setIsOpen((prev) => !prev)}>
          {renderTrigger(selectedOption, isOpen)}
        </div>
      ) : (
        <button
          ref={triggerRef}
          type="button"
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-labelledby={label ? labelId : undefined}
          onClick={() => setIsOpen((prev) => !prev)}
          className={clsx(
            'group flex w-full items-center justify-between transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#708268]',
            sizeClasses,
            variant === 'standard' && [
              'rounded-lg border bg-white shadow-xs',
              error
                ? 'border-red-400 text-red-900 focus-visible:outline-red-500'
                : 'border-[#d9ded9] text-[#172F3B] hover:border-[#a8b5a5]',
              isOpen && 'border-[#708268] ring-2 ring-[#708268]/15',
              disabled && 'cursor-not-allowed bg-[#f6f4ee] opacity-60',
            ],
            variant === 'filter' && [
              'rounded-full border border-[#d9ded9] bg-white text-[#344e56] shadow-xs hover:border-[#a8b5a5] hover:bg-[#faf9f5]',
              isOpen && 'border-[#708268] bg-[#f5f8f3] text-[#172F3B]',
              disabled && 'cursor-not-allowed opacity-60',
            ],
            variant === 'pill' && [
              'rounded-full border border-[#d9ded9] bg-[#faf9f5] px-4 font-semibold text-[#172F3B] hover:bg-white hover:border-[#708268]',
              isOpen && 'border-[#708268] bg-white ring-2 ring-[#708268]/15',
              disabled && 'cursor-not-allowed opacity-60',
            ],
            variant === 'minimal' && [
              'rounded-md text-[#52666b] hover:bg-[#F6F4EE] hover:text-[#172F3B]',
              isOpen && 'bg-[#F6F4EE] text-[#172F3B]',
            ],
            triggerClassName
          )}
        >
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            {CurrentIcon && (
              <span className="shrink-0 text-[#7a8684] transition group-hover:text-[#526b5a]">
                <CurrentIcon size={size === 'sm' ? 14 : size === 'lg' ? 18 : 16} />
              </span>
            )}
            <span className={clsx('truncate font-medium', !selectedOption && 'text-[#8c9794]')}>
              {selectedOption ? selectedOption.label : placeholder}
            </span>
            {selectedOption?.badge && (
              <span className="rounded-full bg-[#edf0e9] px-2 py-0.5 text-[10px] font-semibold text-[#607857]">
                {selectedOption.badge}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0 pl-2">
            {clearable && selectedOption && !disabled && (
              <span
                role="button"
                tabIndex={0}
                aria-label="Clear selection"
                onClick={(e) => {
                  e.stopPropagation();
                  onClear?.();
                }}
                className="flex h-5 w-5 items-center justify-center rounded-full text-[#8c9794] hover:bg-[#e8ece6] hover:text-[#172F3B]"
              >
                <X size={12} />
              </span>
            )}
            <ChevronDown
              size={15}
              className={clsx(
                'text-[#8c9794] transition-transform duration-200 group-hover:text-[#526b5a]',
                isOpen && 'rotate-180 text-[#526b5a]'
              )}
            />
          </div>
        </button>
      )}

      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
      {helperText && !error && <p className="mt-1 text-xs text-[#738080]">{helperText}</p>}

      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="dropdown-menu"
            id={listboxId}
            role="listbox"
            tabIndex={-1}
            aria-labelledby={label ? labelId : undefined}
            initial={{ opacity: 0, scale: 0.96, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -6 }}
            transition={springTransition}
            style={{ transformOrigin: 'top center' }}
            className={clsx(
              'absolute top-full mt-2 z-[60] min-w-[200px] overflow-hidden rounded-2xl border-[1.5px] border-[#e5e3dc] bg-white p-2 shadow-2xl ring-1 ring-black/5',
              placementClasses,
              menuClassName
            )}
          >
            {searchable && (
              <div className="mb-2 flex items-center gap-2 border-b border-[#eeece6] px-2.5 pb-2 pt-1">
                <Search size={14} className="text-[#8c9794] shrink-0" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="w-full bg-transparent text-xs text-[#172F3B] placeholder-[#9ea8a5] focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="text-[#8c9794] hover:text-[#172F3B]"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            )}

            <div data-lenis-prevent className="max-h-64 overflow-y-auto space-y-1 pr-0.5">
              {filteredOptions.length === 0 ? (
                <div className="p-4 text-center text-xs text-[#8c9794]">
                  No matching options found
                </div>
              ) : (
                filteredOptions.map((opt, index) => {
                  const isSelected = opt.value === value;
                  const isFocused = index === focusedIndex;
                  const ItemIcon = opt.icon;

                  return (
                    <motion.div
                      key={String(opt.value)}
                      role="option"
                      aria-selected={isSelected}
                      aria-disabled={opt.disabled}
                      onClick={() => handleSelect(opt)}
                      onMouseEnter={() => setFocusedIndex(index)}
                      className={clsx(
                        'group flex items-center justify-between rounded-xl px-3 py-2.5 text-left transition-colors cursor-pointer',
                        isSelected ? 'bg-[#f4f7f2]' : 'hover:bg-[#FAF9F5]',
                        isFocused && !isSelected && 'bg-[#f8faf6]',
                        opt.disabled && 'cursor-not-allowed opacity-50 hover:bg-transparent'
                      )}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        {ItemIcon && (
                          <span
                            className={clsx(
                              'shrink-0 transition-colors',
                              isSelected ? 'text-[#526b4d]' : 'text-[#8c9794] group-hover:text-[#52666b]'
                            )}
                          >
                            <ItemIcon size={18} strokeWidth={1.8} />
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <p
                            className={clsx(
                              'truncate text-xs sm:text-sm font-semibold tracking-tight',
                              isSelected ? 'text-[#172F3B]' : 'text-[#344e56] group-hover:text-[#172F3B]'
                            )}
                          >
                            {opt.label}
                          </p>
                          {opt.description && (
                            <p className="mt-0.5 truncate text-[11px] text-[#738080]">
                              {opt.description}
                            </p>
                          )}
                        </div>
                      </div>

                      {showIndicator && (
                        <div className="ml-3 shrink-0">
                          {isSelected ? (
                            <motion.div
                              initial={{ scale: 0.6, opacity: 0 }}
                              animate={{ scale: 1, opacity: 1 }}
                              transition={{ type: 'spring', stiffness: 500, damping: 28 }}
                              className="flex h-[22px] w-[22px] items-center justify-center rounded-full border-[2px] border-[#31C051] bg-[#31C051] shadow-xs"
                            >
                              <Check size={13} className="text-white" strokeWidth={3} />
                            </motion.div>
                          ) : (
                            <div className="h-[22px] w-[22px] rounded-full border-[2px] border-[#c9d1c7] transition-colors group-hover:border-[#9db299]" />
                          )}
                        </div>
                      )}
                    </motion.div>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
