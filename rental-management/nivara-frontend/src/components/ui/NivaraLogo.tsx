import clsx from 'clsx';

interface NivaraLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: { box: 'h-7 w-7 rounded-lg', svg: 'h-5 w-5', text: 'text-lg' },
  md: { box: 'h-8 w-8 rounded-lg', svg: 'h-5 w-5', text: 'text-xl' },
  lg: { box: 'h-9 w-9 rounded-xl', svg: 'h-6 w-6', text: 'text-2xl' },
};

export function NivaraLogo({ size = 'md', showWordmark = true, className }: NivaraLogoProps) {
  const s = SIZE_MAP[size];

  return (
    <span className={clsx('inline-flex items-center gap-2.5 select-none', className)}>
      <span
        className={clsx(
          'inline-flex shrink-0 items-center justify-center bg-[#172F3B] shadow-xs dark:bg-[#2c313d]',
          s.box
        )}
        aria-hidden="true"
      >
        <svg viewBox="0 0 32 32" fill="none" className={s.svg}>
          <path
            d="M16 6.5L6.5 14.5H9.5V24.5H22.5V14.5H25.5L16 6.5Z"
            fill="#F6F4EE"
          />
          <path
            d="M13.5 24.5V18.2C13.5 16.82 14.62 15.7 16 15.7C17.38 15.7 18.5 16.82 18.5 18.2V24.5H13.5Z"
            fill="#708268"
          />
        </svg>
      </span>
      {showWordmark && (
        <span
          className={clsx(
            'font-display font-semibold tracking-tight text-[#172F3B] dark:text-[#f4f4f6]',
            s.text
          )}
        >
          nivara<span className="text-[#708268] dark:text-[#9bb592]">.</span>
        </span>
      )}
    </span>
  );
}

export default NivaraLogo;
