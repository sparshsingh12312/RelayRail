import type { TimelineDto } from '@fogmode/shared';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { hhmm } from '../lib/format';

const kindLabel: Record<string, string> = {
  WATCH: 'Watch',
  AT_RISK: 'At risk alert',
  ESCALATE: 'Escalated',
  MISSED: 'Missed + plan B',
  SAFE_AGAIN: 'Safe again',
};

/**
 * "How it decides": the chance of missing over time, with the alert thresholds and the
 * hysteresis band drawn in, and a marker wherever an alert actually fired.
 */
export function DecisionChart({ timeline }: { timeline: TimelineDto }) {
  const data = timeline.evaluations.map((e) => ({
    at: e.at,
    p: Math.round(e.pMiss * 100),
    stale: Math.round(e.stalenessMin),
    kinds: e.notifications,
  }));
  const t = timeline.thresholds;
  const fired = data.filter((d) => d.kinds.length > 0);
  return (
    <section aria-labelledby="how-h" className="rounded-2xl bg-white/[0.04] p-4">
      <h2 id="how-h" className="text-[15px] font-semibold text-ink">
        How it decides
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-haze">
        Each point is one evaluation: 2,000 simulated runs of your journey, P(miss) = share where
        you miss. Older data means a wider spread. We alert at {Math.round(t.atRisk * 100)}% and
        only stand down below {Math.round(t.atRiskExit * 100)}%, so the alert doesn't flap.
      </p>
      <div
        className="mt-3 h-56"
        role="img"
        aria-label={`Chart of the chance of missing over time, ${data.length} evaluations, ${fired.length} alerts fired`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
            <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
            <XAxis
              dataKey="at"
              type="number"
              domain={['dataMin', 'dataMax']}
              tickFormatter={hhmm}
              stroke="#94A3B8"
              fontSize={12}
              tickCount={5}
            />
            <YAxis
              domain={[0, 100]}
              ticks={[0, 35, 60, 85, 100]}
              stroke="#94A3B8"
              fontSize={12}
              unit="%"
            />
            <ReferenceLine
              y={t.watch * 100}
              stroke="#F59E0B"
              strokeOpacity={0.5}
              strokeDasharray="2 4"
              label={{ value: 'watch', fill: '#94A3B8', fontSize: 11, position: 'insideTopLeft' }}
            />
            <ReferenceLine
              y={t.atRisk * 100}
              stroke="#F59E0B"
              label={{ value: 'alert', fill: '#F59E0B', fontSize: 11, position: 'insideTopLeft' }}
            />
            <ReferenceLine
              y={t.atRiskExit * 100}
              stroke="#F59E0B"
              strokeOpacity={0.5}
              strokeDasharray="6 4"
              label={{
                value: 'stand down',
                fill: '#94A3B8',
                fontSize: 11,
                position: 'insideBottomLeft',
              }}
            />
            <ReferenceLine
              y={t.escalate * 100}
              stroke="#EF4444"
              strokeOpacity={0.7}
              strokeDasharray="2 4"
              label={{
                value: 'escalate',
                fill: '#94A3B8',
                fontSize: 11,
                position: 'insideTopLeft',
              }}
            />
            <Tooltip
              contentStyle={{
                background: '#1E293B',
                border: '1px solid #334155',
                borderRadius: 12,
                color: '#E2E8F0',
              }}
              labelFormatter={(v) => `Clock ${hhmm(Number(v))}`}
              formatter={(v, _n, item) => [
                `${String(v)}% (data ${(item?.payload as { stale: number }).stale} min old)`,
                'Chance of missing',
              ]}
            />
            <Line
              type="monotone"
              dataKey="p"
              stroke="#E2E8F0"
              strokeWidth={2.5}
              dot={false}
              isAnimationActive={false}
            />
            {fired.map((d) => (
              <ReferenceDot
                key={`${d.at}-${d.kinds.join()}`}
                x={d.at}
                y={d.p}
                r={6}
                fill={
                  d.kinds.includes('SAFE_AGAIN')
                    ? '#22C55E'
                    : d.kinds.includes('WATCH')
                      ? '#F59E0B'
                      : '#EF4444'
                }
                stroke="#0F172A"
                strokeWidth={2}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      {fired.length > 0 && (
        <ul className="mt-2 space-y-1 text-sm text-haze">
          {fired.map((d) => (
            <li key={`${d.at}-l`} className="tnum">
              {hhmm(d.at)}: {d.kinds.map((k) => kindLabel[k] ?? k).join(', ')} at {d.p}%
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
