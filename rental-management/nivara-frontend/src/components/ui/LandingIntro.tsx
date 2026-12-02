import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { NivaraLogo } from './NivaraLogo';

interface LandingIntroProps {
  onComplete?: () => void;
}

/**
 * Matches the exact Scene.mp4 choreography & full ~4.2s timeline without watermark:
 * 0.0s - 1.5s: Architectural photos continuously move & drift across the light-blue canvas while NIVARA starts on the left.
 * 1.2s - 2.8s: NIVARA glides smoothly from left to right as remaining photos sweep across and fade out.
 * 2.8s - 3.6s: Highlighted NIVARA holds cleanly on the light-blue backdrop.
 * 3.6s - 4.35s: Smooth dissolve transition into LandingPage.
 */
const MOVING_PHOTOS = [
  {
    src: 'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=640&q=80',
    className: 'top-[5%] left-[3%] h-24 w-32 sm:top-[4%] sm:left-[0%] sm:h-48 sm:w-64',
    x: ['-6%', '4%', '12%', '20%'],
    y: ['0%', '-4%', '-8%', '-12%'],
    scale: [1, 1.04, 0.92, 0.82],
    opacity: [1, 1, 0.75, 0],
    delay: 0,
    duration: 2.9,
  },
  {
    src: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=640&q=80',
    className: 'top-[6%] right-[4%] h-24 w-36 sm:top-[5%] sm:right-[12%] sm:h-48 sm:w-72',
    x: ['0%', '-10%', '-22%', '-32%'],
    y: ['0%', '4%', '2%', '-4%'],
    scale: [1, 1.02, 0.9, 0.78],
    opacity: [1, 1, 0.8, 0],
    delay: 0.05,
    duration: 2.8,
  },
  {
    src: 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=640&q=80',
    className: 'bottom-[12%] left-[3%] h-24 w-34 sm:bottom-[8%] sm:left-[4%] sm:h-48 sm:w-68',
    x: ['-4%', '8%', '18%', '28%'],
    y: ['6%', '0%', '-6%', '-12%'],
    scale: [0.92, 1.05, 1, 0.85],
    opacity: [0.65, 1, 0.85, 0],
    delay: 0.15,
    duration: 3.1,
  },
  {
    src: 'https://images.unsplash.com/photo-1600566753376-12c8ab7fb75b?auto=format&fit=crop&w=640&q=80',
    className: 'bottom-[10%] right-[4%] h-24 w-36 sm:bottom-[4%] sm:right-[4%] sm:h-48 sm:w-72',
    x: ['6%', '-6%', '-16%', '-26%'],
    y: ['0%', '-5%', '-10%', '-15%'],
    scale: [1, 1.04, 0.94, 0.82],
    opacity: [1, 1, 0.75, 0],
    delay: 0.1,
    duration: 3.2,
  },
  {
    src: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=560&q=80',
    className: 'top-[22%] right-[5%] h-20 w-28 sm:top-[18%] sm:right-[4%] sm:h-44 sm:w-64',
    x: ['24%', '8%', '-4%', '-14%'],
    y: ['-4%', '4%', '10%', '16%'],
    scale: [0.85, 1.02, 1, 0.88],
    opacity: [0, 0.95, 0.9, 0],
    delay: 0.65,
    duration: 2.8,
  },
  {
    src: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=560&q=80',
    className: 'hidden sm:block top-[26%] left-[22%] h-24 w-36 sm:h-32 sm:w-48',
    x: ['-8%', '10%', '26%', '40%'],
    y: ['0%', '-6%', '-12%', '-18%'],
    scale: [0.95, 1, 0.88, 0.75],
    opacity: [0.85, 1, 0.65, 0],
    delay: 0.2,
    duration: 2.6,
  },
  {
    src: 'https://images.unsplash.com/photo-1600047509807-ba8f99d2cdde?auto=format&fit=crop&w=560&q=80',
    className: 'bottom-[24%] left-[10%] h-20 w-28 sm:bottom-[14%] sm:right-[18%] sm:left-auto sm:h-36 sm:w-56',
    x: ['18%', '4%', '-8%', '-18%'],
    y: ['8%', '0%', '-4%', '-10%'],
    scale: [0.85, 1.03, 0.95, 0.82],
    opacity: [0, 0.95, 0.85, 0],
    delay: 0.85,
    duration: 2.75,
  },
];

export function LandingIntro({ onComplete }: LandingIntroProps) {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 639px)').matches : false
  );
  const [visible, setVisible] = useState(() => {
    if (typeof window === 'undefined') return false;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    if (window.sessionStorage.getItem('nivara_intro_seen') === '1') return false;
    return true;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!visible) {
      onComplete?.();
      return;
    }

    // Full uncut video duration (~3.8s play + 0.75s smooth exit transition)
    const timer = window.setTimeout(() => {
      window.sessionStorage.setItem('nivara_intro_seen', '1');
      setVisible(false);
      onComplete?.();
    }, 3800);

    return () => window.clearTimeout(timer);
  }, [visible, onComplete]);

  const handleSkip = () => {
    window.sessionStorage.setItem('nivara_intro_seen', '1');
    setVisible(false);
    onComplete?.();
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="nivara-landing-intro"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, y: -18, scale: 1.02 }}
          transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-50 flex h-[100dvh] w-full items-center justify-center overflow-hidden bg-gradient-to-br from-[#EAF3FB] via-[#DCEAF7] to-[#CEE1F3] dark:from-[#121923] dark:via-[#172130] dark:to-[#1C2A3B]"
          aria-label="Nivara welcome animation"
        >
          {/* Soft ambient glow */}
          <motion.div
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 0.75, scale: 1.15 }}
            transition={{ duration: 2.2, ease: 'easeOut' }}
            className="pointer-events-none absolute h-[280px] w-[280px] rounded-full bg-white/60 blur-3xl sm:h-[420px] sm:w-[420px] dark:bg-[#5B91A3]/20"
          />

          {/* Continuously moving architectural home photos matching Scene.mp4 */}
          {MOVING_PHOTOS.map((item, idx) => (
            <motion.div
              key={idx}
              initial={{ opacity: item.opacity[0], scale: item.scale[0] }}
              animate={{
                opacity: item.opacity,
                scale: item.scale,
                x: item.x,
                y: item.y,
              }}
              transition={{
                duration: item.duration,
                delay: item.delay,
                times: [0, 0.3, 0.72, 1],
                ease: 'easeInOut',
              }}
              className={`pointer-events-none absolute overflow-hidden rounded-lg border border-white/75 bg-white/60 shadow-lg dark:border-white/10 ${item.className}`}
            >
              <img src={item.src} alt="" className="h-full w-full object-cover" />
            </motion.div>
          ))}

          {/* NIVARA gliding from left to right-center, highlighted at the end */}
          <motion.div
            initial={{ x: isMobile ? '-8vw' : '-20vw', opacity: 0.9, scale: 0.98 }}
            animate={{
              x: isMobile ? ['-8vw', '-6vw', '6vw', '0vw'] : ['-20vw', '-18vw', '14vw', '0vw'],
              opacity: [0.9, 1, 1, 1],
              scale: [0.98, 1, 1.04, 1.08],
            }}
            transition={{
              duration: 3.5,
              times: [0, 0.32, 0.72, 1],
              ease: [0.22, 1, 0.36, 1],
            }}
            className="relative z-10 flex max-w-full flex-col items-center px-4 text-center sm:px-6"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: [0, 0, 1, 1], scale: [0.85, 0.9, 1, 1] }}
              transition={{ duration: 3.4, times: [0, 0.5, 0.78, 1] }}
              className="mb-3"
            >
              <NivaraLogo size="lg" showWordmark={false} />
            </motion.div>

            <h1 className="font-display text-4xl font-semibold tracking-[0.12em] text-[#172F3B] drop-shadow-xs sm:text-7xl sm:tracking-[0.16em] dark:text-[#F2F7FC]">
              NIVARA
              <span className="text-[#5B8767] dark:text-[#9bb592]">.</span>
            </h1>

            <motion.div
              initial={{ scaleX: 0, opacity: 0 }}
              animate={{ scaleX: [0, 0.4, 1], opacity: [0, 0.7, 1] }}
              transition={{ duration: 3.2, times: [0, 0.55, 1], ease: [0.22, 1, 0.36, 1] }}
              className="mt-4 h-[3px] w-28 origin-center rounded-full bg-gradient-to-r from-[#5B91A3] via-[#172F3B] to-[#708268] sm:w-32 dark:from-[#9bb592] dark:via-[#CFEAE0] dark:to-[#5B91A3]"
            />

            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: [0, 0, 1], y: [8, 8, 0] }}
              transition={{ duration: 3.3, times: [0, 0.68, 1] }}
              className="mt-3 max-w-[88vw] text-[11px] font-semibold uppercase tracking-[0.18em] text-[#2F4A63] sm:text-xs sm:tracking-[0.26em] dark:text-[#B8D0E4]"
            >
              The Art of Finding Your Place.
            </motion.p>
          </motion.div>

          {/* Subtle skip button */}
          <button
            type="button"
            onClick={handleSkip}
            className="absolute bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-5 z-20 rounded-full border border-[#172F3B]/15 bg-white/75 px-4 py-1.5 text-xs font-semibold text-[#172F3B] backdrop-blur-sm transition hover:bg-white sm:bottom-6 sm:right-6 dark:border-white/15 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
          >
            Skip
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default LandingIntro;
