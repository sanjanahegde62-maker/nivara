import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useLocation } from 'react-router-dom';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

interface LenisContextValue {
  lenis: Lenis | null;
  scrollTo: (target: string | number | HTMLElement, options?: { immediate?: boolean; offset?: number }) => void;
}

const LenisContext = createContext<LenisContextValue>({
  lenis: null,
  scrollTo: () => {},
});

export function LenisProvider({ children }: { children: ReactNode }) {
  const lenisRef = useRef<Lenis | null>(null);
  const [lenisInstance, setLenisInstance] = useState<Lenis | null>(null);
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    const initLenis = () => {
      if (motionQuery.matches) {
        if (lenisRef.current) {
          lenisRef.current.destroy();
          lenisRef.current = null;
          setLenisInstance(null);
        }
        return;
      }

      // Guard against duplicate initialization in React Strict Mode
      if (lenisRef.current) return;

      const instance = new Lenis({
        autoRaf: true,
        anchors: true,
        lerp: 0.085,
        wheelMultiplier: 1.05,
        smoothWheel: true,
        touchMultiplier: 1.15,
      });

      lenisRef.current = instance;
      setLenisInstance(instance);
    };

    initLenis();

    const handleMotionChange = () => initLenis();
    motionQuery.addEventListener?.('change', handleMotionChange);

    return () => {
      motionQuery.removeEventListener?.('change', handleMotionChange);
      if (lenisRef.current) {
        lenisRef.current.destroy();
        lenisRef.current = null;
        setLenisInstance(null);
      }
    };
  }, []);

  // Synchronize scroll position on React Router navigation
  useEffect(() => {
    if (hash) {
      const targetEl = document.querySelector(hash);
      if (targetEl instanceof HTMLElement) {
        if (lenisRef.current) {
          lenisRef.current.scrollTo(targetEl, { offset: -76 });
        } else {
          targetEl.scrollIntoView();
        }
        return;
      }
    }

    if (lenisRef.current) {
      lenisRef.current.resize();
      lenisRef.current.scrollTo(0, { immediate: true });
    } else {
      window.scrollTo(0, 0);
    }
  }, [pathname, hash]);

  const scrollTo = useCallback(
    (target: string | number | HTMLElement, options?: { immediate?: boolean; offset?: number }) => {
      if (lenisRef.current) {
        lenisRef.current.scrollTo(target, options);
      } else if (typeof target === 'number') {
        window.scrollTo({ top: target, behavior: 'auto' });
      } else if (typeof target === 'string') {
        document.querySelector(target)?.scrollIntoView();
      } else {
        target.scrollIntoView();
      }
    },
    []
  );

  return (
    <LenisContext.Provider value={{ lenis: lenisInstance, scrollTo }}>
      {children}
    </LenisContext.Provider>
  );
}

export function useLenis() {
  return useContext(LenisContext);
}

