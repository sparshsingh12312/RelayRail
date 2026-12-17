import type { StopDto, TrainDto } from '@fogmode/shared';

/**
 * SAMPLE TIMETABLE. Illustrative only: train numbers and names are invented and do not describe real
 * Indian Railways services. Times are IST; `day` counts days after the train's first departure.
 */
type Row = [station: string, arr: string | null, dep: string | null, day?: number];
const t = (number: string, name: string, rows: Row[]): TrainDto => ({
  number,
  name,
  stops: rows.map(([station, arr, dep, day]): StopDto => ({ station, arr, dep, day: day ?? 0 })),
});

export const trains: TrainDto[] = [
  // Into New Delhi (Leg 1 options)
  t('90101', 'Mistline Express', [
    ['ALJN', null, '16:30'],
    ['GZB', '17:38', '17:40'],
    ['NDLS', '18:25', null],
  ]),
  t('90103', 'Doab Intercity', [
    ['AGC', null, '15:00'],
    ['MTJ', '15:48', '15:50'],
    ['NDLS', '18:10', null],
  ]),
  t('90105', 'Hindon Shuttle', [
    ['GZB', null, '18:50'],
    ['NDLS', '19:30', null],
  ]),
  t('90107', 'Night Owl Express', [
    ['ALJN', null, '21:40'],
    ['GZB', '22:53', '22:55'],
    ['NDLS', '23:40', null],
  ]),
  t('90109', 'Yamuna Fog Express', [
    ['AGC', null, '16:45'],
    ['MTJ', '17:28', '17:30'],
    ['NDLS', '19:20', null],
  ]),
  t('90111', 'Ghaziabad Commuter', [
    ['GZB', null, '17:50'],
    ['NDLS', '18:30', null],
  ]),
  // Out of New Delhi towards Panipat / Ambala (Leg 2 options)
  t('90201', 'Fogbelt Passenger', [
    ['NDLS', null, '18:40'],
    ['PNP', '20:05', '20:07'],
    ['UMB', '21:30', null],
  ]),
  t('90203', 'Haryana Link', [
    ['NDLS', null, '19:15'],
    ['PNP', '20:40', null],
  ]),
  t('90205', 'Grand Trunk Mail', [
    ['NDLS', null, '19:42'],
    ['PNP', '21:00', '21:02'],
    ['UMB', '22:20', null],
  ]),
  t('90207', 'Panipat MEMU', [
    ['NDLS', null, '20:30'],
    ['PNP', '22:10', null],
  ]),
  t('90209', 'Midnight Express', [
    ['NDLS', null, '00:10'],
    ['PNP', '01:40', '01:42'],
    ['UMB', '03:05', null],
  ]),
  t('90213', 'Ambala Superfast', [
    ['NDLS', null, '21:15'],
    ['PNP', '22:30', '22:32'],
    ['UMB', '23:45', null],
  ]),
  // Into Lucknow (Leg 1 options)
  t('90301', 'Ganga Fog Express', [
    ['PRYJ', null, '13:00'],
    ['CNB', '16:28', '16:30'],
    ['LKO', '18:00', null],
  ]),
  t('90303', 'Kanpur Lucknow MEMU', [
    ['CNB', null, '17:10'],
    ['LKO', '18:45', null],
  ]),
  t('90305', 'Kashi Link', [
    ['BSB', null, '14:00'],
    ['LKO', '19:20', null],
  ]),
  t('90307', 'Awadh Evening Mail', [
    ['CNB', null, '19:30'],
    ['LKO', '21:00', null],
  ]),
  // Out of Lucknow towards Gorakhpur (Leg 2 options)
  t('90401', 'Saryu Night Express', [
    ['LKO', null, '18:20'],
    ['GKP', '23:00', null],
  ]),
  t('90403', 'Purvanchal Link', [
    ['LKO', null, '19:05'],
    ['GKP', '23:40', null],
  ]),
  t('90405', 'Rapti Mail', [
    ['LKO', null, '20:15'],
    ['GKP', '01:05', null, 1],
  ]),
  t('90407', 'Gorakh Dham Sample', [
    ['LKO', null, '22:30'],
    ['GKP', '03:20', null, 1],
  ]),
  t('90409', 'Gomti Night', [
    ['LKO', null, '21:20'],
    ['GKP', '02:00', null, 1],
  ]),
];

export const trainByNumber = new Map(trains.map((tr) => [tr.number, tr]));
