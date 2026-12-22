import { useEffect, useRef, useState } from 'react';
import { usePrefersReducedMotion } from '../../../hooks/usePrefersReducedMotion';

interface UseScrollRevealOptions {
  threshold?: number;
  rootMargin?: string;
}

export function useScrollReveal<T extends HTMLElement = HTMLDivElement>({
  threshold = 0.05,
  rootMargin = '0px 0px -24px 0px',
}: UseScrollRevealOptions = {}) {
  const ref = useRef<T | null>(null);
  const prefersReducedMotion = usePrefersReducedMotion();
  const canObserve =
    typeof window !== 'undefined' && typeof IntersectionObserver !== 'undefined';

  const [isVisible, setIsVisible] = useState<boolean>(() => prefersReducedMotion || !canObserve);

  useEffect(() => {
    const element = ref.current;
    if (!element || isVisible || prefersReducedMotion || !canObserve) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.boundingClientRect.top <= 0) {
            setIsVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold, rootMargin },
    );

    observer.observe(element);

    return () => {
      observer.disconnect();
    };
  }, [canObserve, isVisible, prefersReducedMotion, rootMargin, threshold]);

  return {
    ref,
    isRevealed: prefersReducedMotion || !canObserve || isVisible,
  };
}
