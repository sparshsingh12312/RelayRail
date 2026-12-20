import { motion, type HTMLMotionProps } from 'motion/react';

const press = { whileHover: { y: -2 }, whileTap: { scale: 0.97, y: 0 } } as const;
const spring = { type: 'spring', stiffness: 500, damping: 30 } as const;

/** The one main action on a screen: bright, lifts on hover, a sheen passes over it. */
export function PrimaryButton({ className = '', children, ...rest }: HTMLMotionProps<'button'>) {
  return (
    <motion.button
      {...press}
      transition={spring}
      className={`btn-primary relative isolate flex min-h-14 items-center justify-center gap-2 overflow-hidden rounded-2xl bg-ink px-6 text-[17px] font-semibold text-night shadow-[0_10px_40px_-12px_rgb(251_191_36/0.55)] transition-shadow hover:shadow-[0_16px_50px_-12px_rgb(251_191_36/0.75)] disabled:pointer-events-none disabled:opacity-50 ${className}`}
      {...rest}
    >
      {children}
    </motion.button>
  );
}

/** A secondary action: outlined, fills softly on hover. */
export function GhostButton({ className = '', children, ...rest }: HTMLMotionProps<'button'>) {
  return (
    <motion.button
      {...press}
      transition={spring}
      className={`flex min-h-14 items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/[0.03] px-6 text-[15px] font-medium text-ink backdrop-blur-sm transition-colors hover:border-white/30 hover:bg-white/[0.08] disabled:pointer-events-none disabled:opacity-50 ${className}`}
      {...rest}
    >
      {children}
    </motion.button>
  );
}
