export type AlertLevel = 'SAFE' | 'WATCH' | 'AT_RISK' | 'MISSED';
export type NotificationKind = 'WATCH' | 'AT_RISK' | 'ESCALATE' | 'MISSED' | 'SAFE_AGAIN';

export interface TransferProfileDto {
  min: number;
  mode: number;
  max: number;
}

export interface StationDto {
  code: string;
  name: string;
  lat: number;
  lon: number;
  transfer: TransferProfileDto;
}

export interface StopDto {
  station: string;
  /** "HH:MM" IST; null at the origin. */
  arr: string | null;
  /** "HH:MM" IST; null at the terminus. */
  dep: string | null;
  /** Days after the train's origin day (0 or 1). */
  day: number;
}

export interface TrainDto {
  number: string;
  name: string;
  stops: StopDto[];
}

export interface LegDto {
  train: string;
  trainName: string;
  from: string;
  to: string;
  /** Scheduled departure / arrival, epoch ms. */
  scheduledDeparture: number;
  scheduledArrival: number;
}

export interface SimStateDto {
  /** Simulated time = simAnchor + (real now - realAnchor) × speed. */
  simAnchor: number;
  realAnchor: number;
  speed: 1 | 10;
  /** Sum of injected Leg 1 delays (minutes): the "true" delay of the simulated feed. */
  trueDelayMin: number;
  /** Feed silent until this simulated time (epoch ms), or null. */
  silentUntil: number | null;
  fogOverride: boolean;
  /** Simulated time fog was turned on (the train starts losing time from here). */
  fogOnAt: number | null;
  slowTransfer: boolean;
}

export interface TripDto {
  id: string;
  demo: boolean;
  createdAt: number;
  active: boolean;
  leg1: LegDto;
  leg2: LegDto;
  /** Masked (a***@example.com) or null. */
  email: string | null;
  emailStatus: 'none' | 'pending' | 'confirmed';
  modifiers: { luggage: boolean; elders: boolean };
  sim: SimStateDto;
}

export interface DelayReportDto {
  at: number;
  delayMin: number;
}

export interface EvaluationDto {
  at: number;
  pMiss: number;
  level: AlertLevel;
  patchy: boolean;
  stalenessMin: number;
  slackMedianMin: number;
  slackP10Min: number;
  slackP90Min: number;
  sigmaMin: number;
  notifications: NotificationKind[];
}

export interface PlanBOptionDto {
  train: string;
  trainName: string;
  departure: number;
  arrival: number;
  pMake: number;
}

export interface FogDto {
  station: string;
  visibilityM: number | null;
  fetchedAt: number | null;
  source: 'open-meteo' | 'simulated' | 'unavailable';
}

export interface TripViewDto {
  trip: TripDto;
  now: number;
  level: AlertLevel;
  pMiss: number;
  percent: number;
  patchy: boolean;
  sentence: string;
  stalenessMin: number;
  lastReportAt: number | null;
  lastDelayMin: number;
  expectedArrival: number;
  expectedDeparture: number;
  transferNeedMin: number;
  /** Median minutes between Leg 1 arriving and Leg 2 leaving. */
  gapMedianMin: number;
  slackMedianMin: number;
  slackP10Min: number;
  slackP90Min: number;
  fog: FogDto;
  planB: { recommended: PlanBOptionDto | null; backup: PlanBOptionDto | null };
}

export interface TimelineDto {
  reports: DelayReportDto[];
  evaluations: EvaluationDto[];
  thresholds: { watch: number; atRisk: number; atRiskExit: number; escalate: number };
}

export interface ApiErrorDto {
  error: { code: string; message: string; details?: unknown };
}
