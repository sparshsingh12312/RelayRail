import type { SimRequest, TripViewDto } from '@fogmode/shared';
import { FlaskConical } from 'lucide-react';
import type { ReactNode } from 'react';
import { hhmm } from '../lib/format';

interface Props {
  view: TripViewDto;
  busy: boolean;
  onSim: (req: SimRequest) => void;
  onEvaluate: () => void;
}

function Btn({
  children,
  onClick,
  pressed,
  disabled,
  label,
}: {
  children: ReactNode;
  onClick: () => void;
  pressed?: boolean;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={pressed}
      aria-label={label}
      className={`min-h-11 rounded-xl px-3 text-sm font-medium transition-colors disabled:opacity-50 ${
        pressed ? 'bg-ink text-night' : 'bg-white/[0.07] text-ink hover:bg-white/[0.12]'
      }`}
    >
      {children}
    </button>
  );
}

/**
 * Demo mode: drives the simulated train feed so anyone can watch the engine handle delays, silence
 * and fog. Clearly labelled so nobody mistakes it for live data.
 */
export function SimPanel({ view, busy, onSim, onEvaluate }: Props) {
  const s = view.trip.sim;
  const silent = s.silentUntil != null && view.now < s.silentUntil;
  return (
    <section
      aria-labelledby="sim-h"
      className="rounded-2xl border border-dashed border-white/20 p-4"
      data-testid="sim-panel"
    >
      <div className="flex items-start justify-between gap-3">
        <h2 id="sim-h" className="flex items-center gap-2 text-[15px] font-semibold text-ink">
          <FlaskConical size={18} aria-hidden="true" /> Demo mode: simulated train feed
        </h2>
        <span className="tnum shrink-0 text-sm text-haze" aria-label="demo clock">
          Clock {hhmm(view.now)}
          {s.speed === 10 ? ' ×10' : ''}
        </span>
      </div>
      <p className="mt-1 text-sm text-haze">
        Play the role of the railway: make the first train late, cut the updates, roll in fog.
      </p>

      <fieldset className="mt-3" disabled={busy}>
        <legend className="text-sm text-haze">Delay the first train</legend>
        <div className="mt-1.5 grid grid-cols-3 gap-2">
          {[5, 15, 30].map((m) => (
            <Btn
              key={m}
              onClick={() => onSim({ action: 'delay', value: m })}
              label={`Add ${m} minutes of delay`}
            >
              +{m} min
            </Btn>
          ))}
        </div>
      </fieldset>

      <fieldset className="mt-3" disabled={busy}>
        <legend className="text-sm text-haze">Conditions</legend>
        <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Btn pressed={silent} onClick={() => onSim({ action: 'silent', value: silent ? 0 : 25 })}>
            {silent ? 'Updates silent' : 'Go silent 25 min'}
          </Btn>
          <Btn
            pressed={s.fogOverride}
            onClick={() => onSim({ action: 'fog', value: !s.fogOverride })}
          >
            {s.fogOverride ? 'Fog on' : 'Roll in fog'}
          </Btn>
          <Btn
            pressed={s.slowTransfer}
            onClick={() => onSim({ action: 'slowTransfer', value: !s.slowTransfer })}
          >
            {s.slowTransfer ? 'Slow change on' : 'Crowded footbridge'}
          </Btn>
        </div>
      </fieldset>

      <fieldset className="mt-3" disabled={busy}>
        <legend className="text-sm text-haze">Time</legend>
        <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Btn onClick={onEvaluate}>Evaluate now</Btn>
          <Btn onClick={() => onSim({ action: 'advance', value: 5 })}>Skip 5 min</Btn>
          <Btn
            pressed={s.speed === 10}
            onClick={() => onSim({ action: 'speed', value: s.speed === 10 ? 1 : 10 })}
          >
            Clock ×10
          </Btn>
          <Btn onClick={() => onSim({ action: 'clear' })}>Clear all</Btn>
        </div>
        <div className="mt-2">
          <button
            type="button"
            onClick={() => onSim({ action: 'reset' })}
            className="min-h-11 text-sm text-haze underline underline-offset-4 hover:text-ink"
          >
            Reset the demo
          </button>
        </div>
      </fieldset>
    </section>
  );
}
