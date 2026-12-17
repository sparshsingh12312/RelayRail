import type { AlertLevel } from '@fogmode/shared';
import { levelColor, levelWord } from '../lib/format';

interface Props {
  level: AlertLevel;
  percent: number;
  sentence: string;
}

/** A point on the semicircle (0 = left end, 1 = right end), centre (100,100), radius r. */
function point(t: number, r: number): [number, number] {
  const a = Math.PI * (1 - t);
  return [100 + r * Math.cos(a), 100 - r * Math.sin(a)];
}

function arc(from: number, to: number, r: number): string {
  const [x1, y1] = point(from, r);
  const [x2, y2] = point(to, r);
  return `M ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2}`;
}

/**
 * The connection-risk gauge. The arc is split at the alert thresholds (35% watch, 60% at risk);
 * the needle sits at the chance of missing. The status word is the largest thing on screen.
 */
export function Gauge({ level, percent, sentence }: Props) {
  const color = levelColor[level];
  const t = Math.min(1, Math.max(0, percent / 100));
  const deg = -90 + t * 180;
  return (
    <section
      aria-labelledby="risk-word"
      className="relative flex flex-col items-center pt-2 text-center"
    >
      <svg viewBox="0 0 200 112" className="w-full max-w-[300px]" aria-hidden="true">
        <path
          d={arc(0, 0.35, 84)}
          stroke="#22C55E"
          strokeOpacity={0.55}
          strokeWidth={14}
          fill="none"
          strokeLinecap="round"
        />
        <path
          d={arc(0.355, 0.6, 84)}
          stroke="#F59E0B"
          strokeOpacity={0.55}
          strokeWidth={14}
          fill="none"
        />
        <path
          d={arc(0.605, 1, 84)}
          stroke="#EF4444"
          strokeOpacity={0.55}
          strokeWidth={14}
          fill="none"
          strokeLinecap="round"
        />
        <path
          d={arc(0, Math.max(0.001, t), 84)}
          stroke={color}
          strokeWidth={14}
          fill="none"
          strokeLinecap="round"
        />
        <g className="needle" style={{ transform: `rotate(${deg}deg)` }}>
          <line
            x1={100}
            y1={100}
            x2={100}
            y2={30}
            stroke="#E2E8F0"
            strokeWidth={3.5}
            strokeLinecap="round"
          />
        </g>
        <circle cx={100} cy={100} r={7} fill="#E2E8F0" />
      </svg>
      <h1
        id="risk-word"
        className="-mt-1 text-[64px] leading-none font-extrabold tracking-[-0.035em]"
        style={{ color }}
        data-testid="risk-word"
      >
        {levelWord[level]}
      </h1>
      <p className="tnum mt-3 text-xl font-semibold text-ink" data-testid="risk-percent">
        {level === 'MISSED' ? 'You will miss this connection' : `${percent}% chance you miss it`}
      </p>
      <p
        className="mt-2 max-w-[34ch] text-[15px] leading-relaxed text-haze"
        data-testid="risk-sentence"
      >
        {sentence}
      </p>
    </section>
  );
}
