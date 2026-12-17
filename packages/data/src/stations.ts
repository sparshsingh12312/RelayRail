import type { StationDto } from '@fogmode/shared';

/**
 * Sample stations on fog-belt corridors of North India. Coordinates are approximate and used only
 * for the Open-Meteo visibility lookup. Transfer profiles (minutes to change trains: fastest, usual,
 * slowest) are illustrative estimates by station size, not official figures.
 */
export const stations: StationDto[] = [
  {
    code: 'NDLS',
    name: 'New Delhi',
    lat: 28.6427,
    lon: 77.2196,
    transfer: { min: 3, mode: 6, max: 12 },
  },
  {
    code: 'GZB',
    name: 'Ghaziabad',
    lat: 28.6497,
    lon: 77.4317,
    transfer: { min: 3, mode: 5, max: 9 },
  },
  {
    code: 'PNP',
    name: 'Panipat',
    lat: 29.3923,
    lon: 76.9705,
    transfer: { min: 2, mode: 4, max: 7 },
  },
  {
    code: 'UMB',
    name: 'Ambala Cantt',
    lat: 30.3393,
    lon: 76.8312,
    transfer: { min: 3, mode: 5, max: 9 },
  },
  {
    code: 'ALJN',
    name: 'Aligarh',
    lat: 27.8862,
    lon: 78.0715,
    transfer: { min: 2, mode: 4, max: 8 },
  },
  {
    code: 'AGC',
    name: 'Agra Cantt',
    lat: 27.158,
    lon: 77.9905,
    transfer: { min: 3, mode: 5, max: 9 },
  },
  {
    code: 'MTJ',
    name: 'Mathura',
    lat: 27.4813,
    lon: 77.6747,
    transfer: { min: 2, mode: 4, max: 8 },
  },
  {
    code: 'CNB',
    name: 'Kanpur Central',
    lat: 26.4541,
    lon: 80.3518,
    transfer: { min: 3, mode: 6, max: 11 },
  },
  {
    code: 'LKO',
    name: 'Lucknow',
    lat: 26.8318,
    lon: 80.9208,
    transfer: { min: 3, mode: 6, max: 12 },
  },
  {
    code: 'GKP',
    name: 'Gorakhpur',
    lat: 26.7605,
    lon: 83.3832,
    transfer: { min: 3, mode: 5, max: 10 },
  },
  {
    code: 'PRYJ',
    name: 'Prayagraj',
    lat: 25.4475,
    lon: 81.8269,
    transfer: { min: 3, mode: 6, max: 11 },
  },
  {
    code: 'BSB',
    name: 'Varanasi',
    lat: 25.3268,
    lon: 82.9867,
    transfer: { min: 3, mode: 6, max: 11 },
  },
];

export const stationByCode = new Map(stations.map((s) => [s.code, s]));
