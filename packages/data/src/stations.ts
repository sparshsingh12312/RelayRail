import type { StationDto, TransferProfileDto } from '@fogmode/shared';
import { STATIONS_TXT } from './generated/india';

/**
 * Every station in India some regular train stops at, from the DataMeet railways dataset (CC0,
 * 2016 snapshot, see scripts/build-timetable.mjs). Coordinates are used for the Open-Meteo weather
 * lookup and the map.
 *
 * Minutes to change trains (fastest, usual, slowest) are estimates by how busy a station is, not
 * official figures. The original corridor stations keep their hand-set profiles and names.
 */
const CURATED: Record<string, Omit<StationDto, 'code'>> = {
  NDLS: { name: 'New Delhi', lat: 28.6427, lon: 77.2196, transfer: { min: 3, mode: 6, max: 12 } },
  GZB: { name: 'Ghaziabad', lat: 28.6497, lon: 77.4317, transfer: { min: 3, mode: 5, max: 9 } },
  PNP: { name: 'Panipat', lat: 29.3923, lon: 76.9705, transfer: { min: 2, mode: 4, max: 7 } },
  UMB: { name: 'Ambala Cantt', lat: 30.3393, lon: 76.8312, transfer: { min: 3, mode: 5, max: 9 } },
  ALJN: { name: 'Aligarh', lat: 27.8862, lon: 78.0715, transfer: { min: 2, mode: 4, max: 8 } },
  AGC: { name: 'Agra Cantt', lat: 27.158, lon: 77.9905, transfer: { min: 3, mode: 5, max: 9 } },
  MTJ: { name: 'Mathura', lat: 27.4813, lon: 77.6747, transfer: { min: 2, mode: 4, max: 8 } },
  CNB: {
    name: 'Kanpur Central',
    lat: 26.4541,
    lon: 80.3518,
    transfer: { min: 3, mode: 6, max: 11 },
  },
  LKO: { name: 'Lucknow', lat: 26.8318, lon: 80.9208, transfer: { min: 3, mode: 6, max: 12 } },
  GKP: { name: 'Gorakhpur', lat: 26.7605, lon: 83.3832, transfer: { min: 3, mode: 5, max: 10 } },
  PRYJ: { name: 'Prayagraj', lat: 25.4475, lon: 81.8269, transfer: { min: 3, mode: 6, max: 11 } },
  BSB: { name: 'Varanasi', lat: 25.3268, lon: 82.9867, transfer: { min: 3, mode: 6, max: 11 } },
};

const BIG: TransferProfileDto = { min: 3, mode: 6, max: 12 };
const MEDIUM: TransferProfileDto = { min: 3, mode: 5, max: 9 };
const SMALL: TransferProfileDto = { min: 2, mode: 4, max: 7 };

/** Transfer estimate from the number of trains that stop there. */
export function transferFor(trainsStopping: number): TransferProfileDto {
  if (trainsStopping >= 120) return BIG;
  if (trainsStopping >= 40) return MEDIUM;
  return SMALL;
}

export interface StationInfo extends StationDto {
  state: string;
  /** Regular trains that stop here. */
  trains: number;
}

export const stations: StationInfo[] = STATIONS_TXT.split('\n').map((line) => {
  const [code, name, lat, lon, state, n] = line.split('|') as [
    string,
    string,
    string,
    string,
    string,
    string,
  ];
  const trains = Number(n);
  return {
    code,
    name,
    lat: Number(lat),
    lon: Number(lon),
    transfer: transferFor(trains),
    state,
    trains,
    ...CURATED[code],
  };
});

export const stationByCode = new Map(stations.map((s) => [s.code, s]));

/**
 * Major junctions across every region, for the nationwide fog board and the scheduled fog fetch.
 * North India's fog belt is listed first.
 */
export const HUB_CODES = [
  'NDLS',
  'LKO',
  'CNB',
  'PRYJ',
  'BSB',
  'GKP',
  'PNBE',
  'DDU',
  'ASR',
  'JAT',
  'CDG',
  'DDN',
  'AGC',
  'GWL',
  'JHS',
  'JP',
  'HWH',
  'NJP',
  'GHY',
  'RNC',
  'BBS',
  'ADI',
  'CSMT',
  'BPL',
  'NGP',
  'R',
  'SC',
  'BZA',
  'VSKP',
  'SBC',
  'MAS',
  'ERS',
  'TVC',
  'MAO',
] as const;

export const hubs: StationInfo[] = HUB_CODES.map((c) => stationByCode.get(c)!).filter(Boolean);
