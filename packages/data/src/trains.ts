import type { StopDto, TrainDto } from '@fogmode/shared';
import { TRAINS_TXT } from './generated/india';

/**
 * Every regular Indian Railways train with its stops, from the DataMeet railways dataset (CC0,
 * https://github.com/datameet/railways, built by scripts/build-timetable.mjs). It is a 2016
 * snapshot, so some times may have changed since. Times are IST; `day` counts days after the
 * train's origin.
 */
const time = (t: string) => (t ? `${t.slice(0, 2)}:${t.slice(2)}` : null);

export const trains: TrainDto[] = TRAINS_TXT.split('\n').map((line) => {
  const [number, name, stops] = line.split('|') as [string, string, string];
  return {
    number,
    name,
    stops: stops.split(';').map((s): StopDto => {
      const [station, arr, dep, day] = s.split(',') as [string, string, string, string];
      return { station, arr: time(arr), dep: time(dep), day: day ? Number(day) : 0 };
    }),
  };
});

export const trainByNumber = new Map(trains.map((t) => [t.number, t]));

/** For each station, the trains that stop there and where in their run. */
export const callsAt = new Map<string, { train: TrainDto; index: number }[]>();
for (const train of trains) {
  train.stops.forEach((s, index) => {
    let list = callsAt.get(s.station);
    if (!list) callsAt.set(s.station, (list = []));
    list.push({ train, index });
  });
}
