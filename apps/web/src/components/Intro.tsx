import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { fogTexture, grainTexture } from './introTextures';

const SEEN_KEY = 'fogmode:intro-seen';
/** Seconds from the first faint lamp to the train reaching you. */
const APPROACH_S = 3.2;
/** Seconds the fog takes to clear after it passes. */
const CLEAR_S = 0.9;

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

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/**
 * Night fog on an open line, drawn on a canvas so it reads like a photograph rather than an
 * illustration: drifting fog banks, a faint pair of rails, and a train you only see as its lamps
 * and a dark mass until it is on top of you. The lamps light up the fog around them, flare as
 * they reach the camera, and the fog then thins away.
 */
function drawScene(canvas: HTMLCanvasElement, fog: HTMLCanvasElement, grain: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  let raf = 0;
  let start = 0;
  let w = 0;
  let h = 0;
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

  const resize = () => {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);

  const glow = (x: number, y: number, r: number, stops: [number, string][]) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    for (const [o, c] of stops) g.addColorStop(o, c);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  };

  const frame = (now: number) => {
    if (!start) start = now;
    const t = (now - start) / 1000;
    const p = clamp01(t / APPROACH_S); // approach progress
    const clear = smooth(APPROACH_S - 0.15, APPROACH_S + CLEAR_S, t); // fog thinning at the end

    // Distance of the train, metres-ish. It runs at a steady speed, so it grows slowly, then fast.
    const z = 70 * (1 - p) + 0.55;
    const vx = w / 2;
    const vy = h * 0.5;
    const unit = (Math.min(w, h) * 0.42) / z; // half-width of the train's face on screen
    const cx = vx;
    const cy = vy + unit * 0.35;
    // Fog swallows light with distance; close up it barely matters.
    const seen = Math.exp(-z / 22);

    // Sky and ground: cold blue-grey, lighter at the horizon where the fog holds the most light.
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0d141d');
    sky.addColorStop(0.5, '#2a333d');
    sky.addColorStop(1, '#10161d');
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Rails: two steel lines to the vanishing point, catching the lamp light near the train.
    const railSpread = w * 0.11;
    for (const side of [-1, 1]) {
      for (const k of [0.92, 1.08]) {
        const g = ctx.createLinearGradient(vx, vy, vx, h);
        g.addColorStop(0, 'rgba(150,160,170,0)');
        g.addColorStop(clamp01((cy - vy) / (h - vy)), `rgba(255,226,170,${0.15 + 0.5 * seen})`);
        g.addColorStop(1, 'rgba(120,130,140,0.35)');
        ctx.strokeStyle = g;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(vx, vy);
        ctx.lineTo(vx + side * railSpread * k * 4.5, h);
        ctx.stroke();
      }
    }

    // Light scattered in the fog around the train.
    ctx.globalCompositeOperation = 'lighter';
    const haze = 0.08 + 0.55 * seen;
    glow(cx, cy, unit * 6 + 60, [
      [0, `rgba(255,214,150,${haze * 0.6})`],
      [0.35, `rgba(220,190,150,${haze * 0.22})`],
      [1, 'rgba(0,0,0,0)'],
    ]);

    // The train's mass: dark, soft-edged, only there once it is near.
    ctx.globalCompositeOperation = 'source-over';
    const mass = smooth(18, 4, z) * 0.92;
    if (mass > 0.01) {
      ctx.save();
      ctx.filter = `blur(${Math.max(1, 10 * (1 - seen))}px)`;
      ctx.fillStyle = `rgba(9,11,15,${mass})`;
      const bw = unit * 2.1;
      const bh = unit * 2.6;
      const r = unit * 0.35;
      const x0 = cx - bw / 2;
      const y0 = cy - bh * 0.72;
      ctx.beginPath();
      ctx.moveTo(x0 + r, y0);
      ctx.lineTo(x0 + bw - r, y0);
      ctx.quadraticCurveTo(x0 + bw, y0, x0 + bw, y0 + r);
      ctx.lineTo(x0 + bw, y0 + bh);
      ctx.lineTo(x0, y0 + bh);
      ctx.lineTo(x0, y0 + r);
      ctx.quadraticCurveTo(x0, y0, x0 + r, y0);
      ctx.fill();
      ctx.restore();
    }

    // Fog banks in front of everything, drifting, parting sideways as it clears.
    const fogAlpha = (0.78 - 0.25 * seen) * (1 - clear);
    const layers = [
      { s: 2.2, speed: 9, a: 0.55, dir: 1 },
      { s: 1.6, speed: -14, a: 0.45, dir: -1 },
      { s: 3.0, speed: 5, a: 0.4, dir: 1 },
    ];
    for (const L of layers) {
      const fw = w * L.s;
      const fh = h * L.s * 0.75;
      const part = L.dir * clear * w * 0.6;
      const x = (w - fw) / 2 + Math.sin(t * 0.25 + L.s) * 40 + t * L.speed + part;
      const y = (h - fh) / 2 + Math.cos(t * 0.2 + L.s) * 20;
      ctx.globalAlpha = fogAlpha * L.a;
      ctx.drawImage(fog, x, y, fw, fh);
    }
    ctx.globalAlpha = 1;

    // Lamps: hot cores with a bloom, seen through the fog, then a flare as they reach you.
    ctx.globalCompositeOperation = 'lighter';
    const lamps: [number, number, number][] = [
      [cx - unit * 0.62, cy + unit * 0.32, 1],
      [cx + unit * 0.62, cy + unit * 0.32, 1],
      [cx, cy - unit * 1.55, 0.8],
    ];
    const bright = 0.25 + 0.75 * Math.pow(seen, 0.6);
    for (const [x, y, k] of lamps) {
      const core = Math.max(1.2, unit * 0.13);
      glow(x, y, core * 14, [
        [0, `rgba(255,236,200,${0.55 * bright * k})`],
        [0.2, `rgba(255,205,140,${0.2 * bright * k})`],
        [1, 'rgba(0,0,0,0)'],
      ]);
      glow(x, y, core * 2.2, [
        [0, `rgba(255,255,250,${bright * k})`],
        [0.6, `rgba(255,240,210,${0.6 * bright * k})`],
        [1, 'rgba(0,0,0,0)'],
      ]);
      // A faint horizontal streak, the way a lens catches a point of light.
      ctx.globalAlpha = 0.35 * bright * k;
      const sg = ctx.createLinearGradient(x - core * 30, y, x + core * 30, y);
      sg.addColorStop(0, 'rgba(255,220,170,0)');
      sg.addColorStop(0.5, 'rgba(255,225,180,0.9)');
      sg.addColorStop(1, 'rgba(255,220,170,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(x - core * 30, y - core * 0.18, core * 60, core * 0.36);
      ctx.globalAlpha = 1;
    }

    // The flare as the lamps fill the frame.
    const flare = smooth(0.8, 0.97, p) * (1 - smooth(APPROACH_S, APPROACH_S + 0.6, t));
    if (flare > 0) {
      ctx.fillStyle = `rgba(255,238,210,${flare * 0.9})`;
      ctx.fillRect(0, 0, w, h);
    }

    // Vignette and film grain: what makes it feel shot rather than drawn.
    ctx.globalCompositeOperation = 'source-over';
    const vg = ctx.createRadialGradient(
      vx,
      vy,
      Math.min(w, h) * 0.3,
      vx,
      vy,
      Math.max(w, h) * 0.75,
    );
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 0.07;
    const gx = Math.floor(Math.random() * 64);
    const gy = Math.floor(Math.random() * 64);
    const pattern = ctx.createPattern(grain, 'repeat');
    if (pattern) {
      ctx.save();
      ctx.translate(-gx, -gy);
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, w + 64, h + 64);
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', resize);
  };
}

/**
 * The first-load intro: the screen is fogged in, a train's lamps come out of the fog from the
 * centre, it rushes past, and the fog clears to show the site. Plays once per browser session and
 * can be skipped by click, Escape or the Skip button.
 */
export function Intro() {
  const [show, setShow] = useState(shouldPlay);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const finish = useCallback(() => {
    try {
      sessionStorage.setItem(SEEN_KEY, '1');
    } catch {
      /* private mode: the intro just plays again next time */
    }
    setShow(false);
  }, []);

  useEffect(() => {
    if (!show || !canvasRef.current) return;
    const stop = drawScene(canvasRef.current, fogTexture(), grainTexture());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') finish();
    };
    window.addEventListener('keydown', onKey);
    const done = window.setTimeout(finish, (APPROACH_S + CLEAR_S * 0.6) * 1000);
    document.documentElement.style.overflow = 'hidden';
    return () => {
      stop();
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(done);
      document.documentElement.style.overflow = '';
    };
  }, [show, finish]);

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key="intro"
          className="fixed inset-0 z-[100] cursor-pointer overflow-hidden bg-[#10161d]"
          exit={{ opacity: 0 }}
          transition={{ duration: 0.7, ease: 'easeOut' }}
          onClick={finish}
          role="presentation"
          data-testid="intro"
        >
          <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-hidden="true" />
          <motion.p
            className="pointer-events-none absolute inset-x-0 bottom-[18%] text-center text-[13px] font-semibold tracking-[0.4em] text-white/70"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 1, 0] }}
            transition={{ duration: APPROACH_S * 0.8, times: [0, 0.25, 0.7, 1] }}
          >
            FOG MODE
          </motion.p>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              finish();
            }}
            className="absolute right-5 bottom-5 z-10 rounded-full border border-white/15 bg-black/30 px-4 py-2 text-sm text-white/70 backdrop-blur transition hover:border-white/30 hover:text-white"
          >
            Skip intro
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
