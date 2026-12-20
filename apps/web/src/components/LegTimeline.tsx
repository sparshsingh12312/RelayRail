import type { TripViewDto } from '@fogmode/shared';
import { Footprints } from 'lucide-react';
import { hhmm, signedMin, waitLabel } from '../lib/format';

interface Props {
  view: TripViewDto;
  stationName: (code: string) => string;
}

function Stop({
  name,
  time,
  expected,
  late,
  dim,
}: {
  name: string;
  time: string;
  expected?: string;
  late?: boolean;
  dim?: boolean;
}) {
  return (
    <li className="relative flex items-baseline justify-between gap-3 pl-7">
      <span
        aria-hidden="true"
        className={`absolute top-1.5 left-0 size-3.5 rounded-full border-[3px] ${dim ? 'border-rail bg-night' : 'border-ink bg-night'}`}
      />
      <span className={`text-[15px] ${dim ? 'text-haze' : 'font-medium text-ink'}`}>{name}</span>
      <span className="tnum shrink-0 text-right text-[15px]">
        {expected && expected !== time ? (
          <>
            <s className="mr-1.5 text-haze" aria-label={`scheduled ${time}`}>
              {time}
            </s>
            <span
              className={late ? 'font-semibold text-watch' : 'text-ink'}
              aria-label={`expected ${expected}`}
            >
              {expected}
            </span>
          </>
        ) : (
          <span className="text-ink">{time}</span>
        )}
      </span>
    </li>
  );
}

/** The trip drawn as a rail line: two legs, scheduled vs expected, and the change in between. */
export function LegTimeline({ view, stationName }: Props) {
  const { leg1, leg2 } = view.trip;
  const lateArr = view.expectedArrival - leg1.scheduledArrival > 60_000;
  const gap = Math.round(view.gapMedianMin);
  const need = Math.round(view.transferNeedMin);
  const tight = gap < need;
  return (
    <section aria-labelledby="timeline-h" className="rounded-2xl bg-white/[0.04] p-4">
      <h2 id="timeline-h" className="text-[15px] font-semibold text-ink">
        Your journey
      </h2>
      <div className="mt-3 text-sm text-haze">
        {leg1.trainName} <span className="tnum">{leg1.train}</span>, {signedMin(view.lastDelayMin)}
      </div>
      <ol className="relative mt-2 space-y-3 before:absolute before:top-2 before:bottom-2 before:left-[6px] before:w-[2px] before:bg-rail">
        <Stop name={stationName(leg1.from)} time={hhmm(leg1.scheduledDeparture)} dim />
        <Stop
          name={stationName(leg1.to)}
          time={hhmm(leg1.scheduledArrival)}
          expected={hhmm(view.expectedArrival)}
          late={lateArr}
        />
      </ol>
      <div
        className={`my-3 ml-7 flex items-center gap-2 rounded-xl px-3 py-2 text-sm ${tight ? 'bg-watch/10 text-amber-200' : 'bg-white/[0.04] text-haze'}`}
      >
        <Footprints size={16} aria-hidden="true" />
        <span className="tnum">
          Change trains: you need ~{need} min, you'll have {gap > 0 ? `~${waitLabel(gap)}` : 'no time'}
        </span>
      </div>
      <div className="text-sm text-haze">
        {leg2.trainName} <span className="tnum">{leg2.train}</span>
      </div>
      <ol className="relative mt-2 space-y-3 before:absolute before:top-2 before:bottom-2 before:left-[6px] before:w-[2px] before:bg-rail">
        <Stop
          name={stationName(leg2.from)}
          time={hhmm(leg2.scheduledDeparture)}
          expected={hhmm(view.expectedDeparture)}
        />
        <Stop name={stationName(leg2.to)} time={hhmm(leg2.scheduledArrival)} dim />
      </ol>
    </section>
  );
}
