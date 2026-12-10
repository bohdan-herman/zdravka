'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * One history entry per step (03 § Stepper): browser back goes to the
 * previous step. The URL (and its `#t=` fragment) never changes.
 */
export function useStepHistory(initial = 0) {
  const [step, setStep] = useState(initial);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  useEffect(() => {
    window.history.replaceState({ step: initial }, '');
    const onPop = (event: PopStateEvent) => {
      const state: unknown = event.state;
      const target =
        typeof state === 'object' && state !== null && typeof (state as { step?: unknown }).step === 'number'
          ? (state as { step: number }).step
          : 0;
      moved.current = true;
      setStep(target);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [initial]);

  // Step change = instant, scroll to top, focus on the H1 (B1 microinteractions).
  useEffect(() => {
    if (!moved.current) return;
    window.scrollTo({ top: 0 });
    heading.current?.focus();
  }, [step]);

  const goTo = useCallback((target: number) => {
    moved.current = true;
    window.history.pushState({ step: target }, '');
    setStep(target);
  }, []);

  return { step, goTo, heading };
}
