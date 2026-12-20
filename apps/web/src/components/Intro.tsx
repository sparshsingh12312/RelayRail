import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useState } from 'react';

const SEEN_KEY = 'fogmode:intro-seen';
/** How long the train takes to come out of the fog, in seconds. */
const APPROACH_S = 2.4;

/** True while the intro has not played yet in this session (pages can delay their entrance). */
export function shouldPlay(): boolean {
  if (typeof window === 'undefined') return false;
  if (navigator.webdriver) return false;
  try {
    return sessionStorage.getItem(SEEN_KEY) !== '1';
  } catch {
    return true;
  }
}

/** A locomotive seen head-on: cab, two windscreens, three lamps, buffers. */
function Locomotive() {
  return (
    <svg viewBox="0 0 200 230" className="h-full w-full" aria-hidden="true">
      <defs>
        <linearGradient id="loco-body" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#9b2c2c" />
          <stop offset="1" stopColor="#5b1717" />
        </linearGradient>
        <radialGradient id="lamp" r="0.5">
          <stop offset="0" stopColor="#fffbe8" />
          <stop offset="0.5" stopColor="#ffe08a" />
          <stop offset="1" stopColor="#ffe08a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path d="M70 18 L100 4 L130 18" stroke="#2b2f36" strokeWidth="4" fill="none" />
      <rect x="22" y="22" width="156" height="180" rx="26" fill="url(#loco-body)" />
      <rect x="22" y="128" width="156" height="16" fill="#f3e3c3" />
      <rect x="38" y="42" width="56" height="58" rx="8" fill="#1b2330" />
      <rect x="106" y="42" width="56" height="58" rx="8" fill="#1b2330" />
      <path d="M42 48 L64 48 L46 82 Z" fill="#ffffff" opacity="0.12" />
      <path d="M110 48 L132 48 L114 82 Z" fill="#ffffff" opacity="0.12" />
      <circle cx="100" cy="32" r="6" fill="#fff6d5" />
      <circle cx="56" cy="166" r="9" fill="#fff6d5" />
      <circle cx="144" cy="166" r="9" fill="#fff6d5" />
      <circle cx="100" cy="32" r="22" fill="url(#lamp)" />
      <circle cx="56" cy="166" r="30" fill="url(#lamp)" />
      <circle cx="144" cy="166" r="30" fill="url(#lamp)" />
      <rect x="30" y="202" width="140" height="10" rx="3" fill="#2b2f36" />
      <rect x="40" y="212" width="22" height="14" rx="4" fill="#3a3f47" />
      <rect x="138" y="212" width="22" height="14" rx="4" fill="#3a3f47" />
    </svg>
  );
}

/** Soft banks of fog. `side` decides which way the bank parts when the train arrives. */
const banks = [
  { side: -1, top: '-10%', left: '-30%', w: '90vw', h: '70vh', o: 0.9 },
  { side: 1, top: '-5%', left: '35%', w: '95vw', h: '75vh', o: 0.85 },
  { side: -1, top: '40%', left: '-35%', w: '100vw', h: '80vh', o: 0.95 },
  { side: 1, top: '45%', left: '30%', w: '100vw', h: '80vh', o: 0.9 },
  { side: -1, top: '15%', left: '-10%', w: '70vw', h: '60vh', o: 0.6 },
  { side: 1, top: '20%', left: '25%', w: '70vw', h: '60vh', o: 0.6 },
];

/**
 * The first-load intro: the screen is fogged in, a train comes out of the fog towards you from the
 * centre, and as it passes the fog parts to show the site. Plays once per browser session, can be
 * skipped by click, Escape or the Skip button.
 */
export function Intro() {
  const [show, setShow] = useState(shouldPlay);
  const [parting, setParting] = useState(false);

  const finish = useCallback(() => {
    try {
      sessionStorage.setItem(SEEN_KEY, '1');
    } catch {
      /* private mode: the intro just plays again next time */
    }
    setShow(false);
  }, []);

  useEffect(() => {
    if (!show) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') finish();
    };
    window.addEventListener('keydown', onKey);
    const t1 = window.setTimeout(() => setParting(true), APPROACH_S * 1000 - 250);
    const t2 = window.setTimeout(finish, APPROACH_S * 1000 + 650);
    document.documentElement.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      document.documentElement.style.overflow = '';
    };
  }, [show, finish]);

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key="intro"
          className="fixed inset-0 z-[100] cursor-pointer overflow-hidden bg-night"
          exit={{ opacity: 0 }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
          onClick={finish}
          role="presentation"
          data-testid="intro"
        >
          {
            <>
              {/* Rails running to the vanishing point in the centre. */}
              <svg
                className="absolute inset-0 h-full w-full"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path d="M50 50 L18 100 M50 50 L82 100" stroke="#475569" strokeWidth="0.35" />
                <path d="M50 50 L36 100 M50 50 L64 100" stroke="#334155" strokeWidth="0.2" />
              </svg>

              <motion.div
                className="absolute top-1/2 left-1/2 h-[230px] w-[200px]"
                style={{ x: '-50%', y: '-50%' }}
                initial={{ scale: 0.03, opacity: 0 }}
                animate={{ scale: [0.03, 0.35, 7, 9], opacity: [0, 1, 1, 0] }}
                transition={{
                  duration: APPROACH_S,
                  times: [0, 0.6, 0.93, 1],
                  ease: ['easeIn', [0.7, 0, 0.9, 0.4], 'easeOut'],
                }}
              >
                <Locomotive />
              </motion.div>

              {/* Headlight glare that floods the screen as the train reaches you. */}
              <motion.div
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'radial-gradient(circle at 50% 50%, rgb(255 236 170 / 0.85), rgb(255 236 170 / 0) 55%)',
                }}
                initial={{ opacity: 0 }}
                animate={{ opacity: [0, 0.15, 1, 0] }}
                transition={{ duration: APPROACH_S + 0.5, times: [0, 0.55, 0.88, 1] }}
              />
            </>
          }

          {banks.map((b, i) => (
            <motion.div
              key={i}
              className="pointer-events-none absolute rounded-full blur-3xl"
              style={{
                top: b.top,
                left: b.left,
                width: b.w,
                height: b.h,
                background:
                  'radial-gradient(ellipse at center, rgb(186 198 214 / 0.42), rgb(120 136 158 / 0.2) 45%, transparent 70%)',
              }}
              initial={{ opacity: b.o, x: 0 }}
              animate={
                parting
                  ? { opacity: 0, x: `${b.side * 70}vw`, scale: 1.3 }
                  : { opacity: b.o, x: [`${b.side * -3}vw`, `${b.side * 3}vw`] }
              }
              transition={
                parting
                  ? { duration: 0.9, ease: [0.4, 0, 0.2, 1] }
                  : { duration: 6, repeat: Infinity, repeatType: 'mirror', ease: 'easeInOut' }
              }
            />
          ))}

          <motion.div
            className="pointer-events-none absolute inset-x-0 top-[58%] text-center"
            initial={{ opacity: 0, y: 8 }}
            animate={parting ? { opacity: 0 } : { opacity: [0, 1, 1, 0], y: 0 }}
            transition={{ duration: APPROACH_S * 0.85, times: [0, 0.25, 0.7, 1] }}
          >
            <p className="text-[13px] font-semibold tracking-[0.35em] text-ink/80">FOG MODE</p>
          </motion.div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              finish();
            }}
            className="absolute right-5 bottom-5 z-10 rounded-full border border-white/15 bg-night/60 px-4 py-2 text-sm text-haze backdrop-blur transition hover:border-white/30 hover:text-ink"
          >
            Skip intro
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
