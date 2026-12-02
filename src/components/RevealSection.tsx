import { ReactNode } from 'react';
import { motion } from 'framer-motion';

interface RevealSectionProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  yOffset?: number;
  immediate?: boolean;
}

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function RevealSection({
  children,
  className,
  delay = 0,
  yOffset = 10,
  immediate = false,
}: RevealSectionProps) {
  if (immediate) {
    return (
      <motion.div
        initial={{ opacity: 0.92, y: Math.min(yOffset, 8) }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, delay: Math.min(delay, 0.08), ease: EASE_OUT_EXPO }}
        className={className}
      >
        {children}
      </motion.div>
    );
  }

  // Zero-latency content availability: never trap sections at opacity: 0 on anchor jumps or fast scroll
  return (
    <div className={className}>
      {children}
    </div>
  );
}
