import { useEffect, useMemo, useRef } from 'react';
import {
  useInView,
  useMotionValue,
  useReducedMotionConfig,
  useSpring,
} from 'framer-motion';

export interface NumberTickerProps {
  value: number;
  startValue?: number;
  direction?: 'up' | 'down';
  delay?: number;
  decimalPlaces?: number;
  locale?: string;
  prefix?: string;
  suffix?: string;
  className?: string;
}

const FORMATTER_CACHE = new Map<string, Intl.NumberFormat>();
function getNumberFormatter(locale: string, decimalPlaces: number): Intl.NumberFormat {
  const key = `${locale}:${decimalPlaces}`;
  let fmt = FORMATTER_CACHE.get(key);
  if (!fmt) {
    fmt = new Intl.NumberFormat(locale, {
      minimumFractionDigits: decimalPlaces,
      maximumFractionDigits: decimalPlaces,
    });
    FORMATTER_CACHE.set(key, fmt);
  }
  return fmt;
}

export function NumberTicker({
  value,
  startValue = 0,
  direction = 'up',
  delay = 0,
  decimalPlaces = 0,
  locale = 'nl-NL',
  prefix = '',
  suffix = '',
  className = '',
}: NumberTickerProps): JSX.Element {
  const ref = useRef<HTMLSpanElement>(null);
  const reducedMotion = useReducedMotionConfig();
  const isInView = useInView(ref, { once: true, margin: '0px' });

  const initialNumeric = direction === 'down' ? value : startValue;
  const targetNumeric = direction === 'down' ? startValue : value;

  const motionValue = useMotionValue(
    reducedMotion ? targetNumeric : initialNumeric
  );
  const springValue = useSpring(motionValue, {
    damping: 42,
    stiffness: 180,
  });

  const formatter = useMemo(
    () => getNumberFormatter(locale, decimalPlaces),
    [locale, decimalPlaces]
  );

  const formatNumber = (num: number): string => {
    const safe = Number.isFinite(num) ? num : 0;
    const formatted = formatter.format(Number(safe.toFixed(decimalPlaces)));
    return `${prefix}${formatted}${suffix}`;
  };

  useEffect(() => {
    if (reducedMotion) {
      motionValue.jump(targetNumeric);
      if (ref.current) {
        ref.current.textContent = formatNumber(targetNumeric);
      }
      return;
    }

    if (!isInView) return;

    if (delay <= 0) {
      motionValue.set(targetNumeric);
      return;
    }

    const timer = window.setTimeout(() => {
      motionValue.set(targetNumeric);
    }, delay * 1000);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isInView, targetNumeric, delay, reducedMotion, motionValue]);

  useEffect(() => {
    const unsubscribe = springValue.on('change', (latest) => {
      if (ref.current) {
        ref.current.textContent = formatNumber(latest);
      }
    });
    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [springValue, decimalPlaces, locale, prefix, suffix]);

  return (
    <span
      ref={ref}
      className={`inline-block tabular-nums tracking-tight ${className}`}
    >
      {formatNumber(reducedMotion ? targetNumeric : initialNumeric)}
    </span>
  );
}

export default NumberTicker;
