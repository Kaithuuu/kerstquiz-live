import { useRef, type ReactNode } from 'react';
import { motion, useInView, useReducedMotionConfig } from 'framer-motion';

export interface BlurFadeProps {
  children: ReactNode;
  className?: string;
  duration?: number;
  delay?: number;
  yOffset?: number;
  inView?: boolean;
  blur?: string;
}

export function BlurFade({
  children,
  className = '',
  duration = 0.4,
  delay = 0,
  yOffset = 10,
  inView = false,
  blur = '6px',
}: BlurFadeProps): JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotionConfig();
  const inViewResult = useInView(ref, { once: true, margin: '-40px' });
  const isVisible = !inView || inViewResult;

  if (reducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      ref={ref}
      initial={{ y: yOffset, opacity: 0, filter: `blur(${blur})` }}
      animate={
        isVisible
          ? { y: 0, opacity: 1, filter: 'blur(0px)' }
          : { y: yOffset, opacity: 0, filter: `blur(${blur})` }
      }
      transition={{
        delay: 0.03 + delay,
        duration,
        ease: [0.22, 1, 0.36, 1],
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export default BlurFade;
