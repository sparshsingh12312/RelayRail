import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FRAG, VERT } from './introShader';

const SEEN_KEY = 'fogmode:intro-seen';
/** Where the train starts (metres down the line) and how fast it comes, m/s. */
const START_Z = -130;
const SPEED = 50;
/** Seconds into the intro the train starts moving, the signal turns green, and the fog lifts. */
const RUN_AT = 0.3;
const GREEN_AT = 1.35;
const REVEAL_AT = 3.35;
const REVEAL_S = 1.2;
/** Total length; Home times its entrance against this. */
export const INTRO_S = REVEAL_AT + REVEAL_S;
/** Upper bound on rendered pixels, to keep the raymarch smooth on phones. */
const MAX_PIXELS = 800_000;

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

/** Where the train's nose is at time t: far down the line, then running in at a steady speed. */
const trainZ = (t: number) => START_Z + SPEED * Math.max(0, t - RUN_AT);

/** Renders the shader scene on the canvas. Returns a stop function, or null without WebGL. */
function runScene(canvas: HTMLCanvasElement, holder: HTMLElement): (() => void) | null {
  const gl = canvas.getContext('webgl', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    powerPreference: 'high-performance',
  });
  if (!gl) return null;
  const compile = (type: number, src: string) => {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.warn('intro shader', gl.getShaderInfoLog(sh));
      return null;
    }
    return sh;
  };
  const vs = compile(gl.VERTEX_SHADER, VERT);
  const fs = compile(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return null;
  const prog = gl.createProgram()!;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
  const u = (name: string) => gl.getUniformLocation(prog, name);
  const uRes = u('uRes');
  const uTime = u('uTime');
  const uTrainZ = u('uTrainZ');
  const uSpeed = u('uSpeed');
  const uSignal = u('uSignal');
  const uReveal = u('uReveal');
  const uShake = u('uShake');
  const uFade = u('uFade');

  // Fog is soft, so it renders below full resolution; drop further if frames run slow.
  let scale = Math.min(window.devicePixelRatio || 1, 1.25);
  const fit = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const pixels = matchMedia('(pointer: coarse)').matches ? MAX_PIXELS * 0.45 : MAX_PIXELS;
    const budget = Math.sqrt(pixels / Math.max(1, w * h));
    const s = Math.min(scale, budget);
    canvas.width = Math.max(1, Math.round(w * s));
    canvas.height = Math.max(1, Math.round(h * s));
    gl.viewport(0, 0, canvas.width, canvas.height);
  };
  fit();
  window.addEventListener('resize', fit);

  let raf = 0;
  let start = 0;
  let last = 0;
  let slow = 0;
  let frames = 0;
  // Dev only: ?introT=2.5 freezes the scene at that second, for tuning the look.
  const frozen = import.meta.env.DEV
    ? Number(new URLSearchParams(location.search).get('introT'))
    : 0;
  const frame = (now: number) => {
    if (!start) start = now;
    const t = frozen || (now - start) / 1000;
    // Skip the first frames (shader warm-up) and pages in background tabs, which run slow anyway.
    if (last && ++frames > 15 && !document.hidden) {
      const ms = now - last;
      slow = ms > 30 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 10 && scale > 0.55) {
        scale *= 0.72;
        slow = 0;
        fit();
      }
    }
    last = now;
    const z = trainZ(t);
    const reveal = smooth(REVEAL_AT, REVEAL_AT + REVEAL_S, t);
    if (reveal > 0) holder.style.background = 'transparent';
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uTime, t);
    gl.uniform1f(uTrainZ, z);
    gl.uniform1f(uSpeed, t > RUN_AT ? SPEED : 0);
    gl.uniform1f(uSignal, smooth(GREEN_AT, GREEN_AT + 0.12, t));
    gl.uniform1f(uReveal, reveal);
    gl.uniform1f(uShake, Math.exp(-Math.abs(z - 2) / 9) * (1 - reveal));
    gl.uniform1f(uFade, smooth(0, 0.7, t));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', fit);
    gl.deleteBuffer(buf);
    gl.deleteProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
  };
}

/**
 * The first-load intro: a foggy night on the line, a train's lamps cut through it from the
 * distance, the signal goes green, it rushes past, and the fog burns away to show the site.
 * Plays once per browser session; click, Escape, Enter, Space or the Skip button end it.
 */
export function Intro() {
  const [show, setShow] = useState(shouldPlay);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const holderRef = useRef<HTMLDivElement>(null);

  const finish = useCallback(() => {
    try {
      sessionStorage.setItem(SEEN_KEY, '1');
    } catch {
      /* private mode: the intro just plays again next time */
    }
    setShow(false);
  }, []);

  useEffect(() => {
    if (!show || !canvasRef.current || !holderRef.current) return;
    const stop = runScene(canvasRef.current, holderRef.current);
    if (!stop) {
      finish(); // no WebGL: go straight to the site
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') finish();
    };
    window.addEventListener('keydown', onKey);
    const hold = import.meta.env.DEV && new URLSearchParams(location.search).has('introT');
    const done = hold ? 0 : window.setTimeout(finish, INTRO_S * 1000);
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
          ref={holderRef}
          className="fixed inset-0 z-[100] cursor-pointer overflow-hidden bg-black"
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
          onClick={finish}
          role="presentation"
          data-testid="intro"
        >
          <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-hidden="true" />
          <motion.div
            className="pointer-events-none absolute inset-x-0 bottom-[14%] text-center text-white"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 1, 0] }}
            transition={{ duration: REVEAL_AT - 0.2, times: [0, 0.3, 0.75, 1], ease: 'easeInOut' }}
          >
            <motion.p
              className="text-2xl font-bold tracking-tight text-white/90 md:text-3xl"
              initial={{ letterSpacing: '0.35em', filter: 'blur(6px)' }}
              animate={{ letterSpacing: '-0.01em', filter: 'blur(0px)' }}
              transition={{ duration: 2.2, ease: [0.16, 1, 0.3, 1] }}
            >
              RelayTrain
            </motion.p>
            <motion.p
              className="mt-2 text-[13px] text-white/50"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.9, duration: 0.8 }}
            >
              Know before you run
            </motion.p>
          </motion.div>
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
