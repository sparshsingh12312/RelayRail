import { randomUUID } from 'node:crypto';
import { fetchStationFog } from './handlers/fogFetcher';
import { DEMO_TRIP, laterServices, planTrip, stationByCode, TimetableError } from '@fogmode/data';
import {
  assessRisk,
  decideAlert,
  defaultConfig,
  explain,
  latestReport,
  percent,
  planB,
  type AlertState,
  type NotificationKind,
  type RiskInput,
} from '@fogmode/engine';
import {
  istHHMM,
  maskEmail,
  type CreateTripRequest,
  type EvaluationDto,
  type FogDto,
  type PlanBOptionDto,
  type SimRequest,
  type TimelineDto,
  type TripDto,
  type TripViewDto,
} from '@fogmode/shared';
import * as db from './db';
import { HttpError, notFound } from './errors';
import { emitMetrics } from './metrics';
import { publishAlert, subscribeEmail, subscriptionStatus, unsubscribe } from './notify';
import { providerFromEnv, type TrainStatusProvider } from './provider';
import { initialSim, MIN, reanchor, SIM_FOG_VISIBILITY_M, simNow, trueDelay } from './sim';

/** GET /trips/{id} re-evaluates at most this often (real time). */
export const EVAL_ON_READ_MS = 20_000;
/** Trips stop being evaluated this long after Leg 2 has left (simulated time). */
const DEACTIVATE_AFTER_MIN = 30;
/** Demo trips stop being evaluated after this much real time. */
const DEMO_MAX_AGE_MS = 6 * 3_600_000;

export interface Deps {
  provider: TrainStatusProvider;
  realNow: () => number;
  /** Fetches live visibility for a station with no fresh cached reading; absent in tests. */
  fetchFog?: (station: string) => Promise<number | null>;
}
export const defaultDeps = (): Deps => ({
  provider: providerFromEnv(),
  realNow: Date.now,
  fetchFog: process.env.FOG_ON_DEMAND === 'off' ? undefined : (code) => fetchStationFog(code),
});

/** A cached visibility reading older than this is refetched when a trip needs it. */
const FOG_STALE_MS = 90 * 60_000;

export function toTripDto(t: db.TripRecord, emailStatus: TripDto['emailStatus']): TripDto {
  return {
    id: t.id,
    demo: t.demo,
    createdAt: t.createdAt,
    active: t.active,
    leg1: t.leg1,
    leg2: t.leg2,
    email: t.email ? maskEmail(t.email) : null,
    emailStatus,
    modifiers: t.modifiers,
    sim: t.sim,
  };
}

export async function createTrip(
  req: CreateTripRequest & { demo: boolean },
  deps: Deps = defaultDeps(),
): Promise<TripDto> {
  const realNow = deps.realNow();
  const id = randomUUID();
  let legs;
  try {
    if (req.demo) {
      // The demo runs on a simulated clock that starts shortly before Leg 1 is due in.
      const probe = planTrip(DEMO_TRIP.leg1, DEMO_TRIP.leg2, realNow);
      legs = probe;
    } else {
      legs = planTrip(req.leg1, req.leg2, realNow);
    }
  } catch (err) {
    if (err instanceof TimetableError) throw new HttpError(400, err.code, err.message);
    throw err;
  }
  if (!req.demo && req.leg1.change !== legs.leg2.from) {
    throw new HttpError(400, 'BAD_CONNECTION', 'Leg 2 must start at the change station');
  }
  const simStart = req.demo
    ? legs.leg1.scheduledArrival - DEMO_TRIP.minutesBeforeArrival * MIN
    : realNow;
  const trip: db.TripRecord = {
    id,
    demo: req.demo,
    createdAt: realNow,
    active: true,
    leg1: legs.leg1,
    leg2: legs.leg2,
    email: req.email ?? null,
    subscriptionArn: null,
    modifiers: { luggage: !!req.modifiers?.luggage, elders: !!req.modifiers?.elders },
    sim: initialSim(simStart, realNow),
    lastEvalAt: null,
  };
  if (trip.email) trip.subscriptionArn = await subscribeEmail(id, trip.email);
  await db.putTrip(trip);
  // The feed opens with an on-time report at the start of the trip.
  await db.putReports(id, [{ at: simStart, delayMin: 0 }]);
  await evaluateTrip(id, deps, { force: true });
  return toTripDto(trip, trip.email ? 'pending' : 'none');
}

async function loadFog(station: string, trip: db.TripRecord, deps: Deps): Promise<FogDto> {
  if (trip.sim.fogOverride) {
    return { station, visibilityM: SIM_FOG_VISIBILITY_M, fetchedAt: null, source: 'simulated' };
  }
  let f = await db.getFog(station);
  const realNow = deps.realNow();
  if (deps.fetchFog && (!f || realNow - f.fetchedAt > FOG_STALE_MS)) {
    try {
      const v = await deps.fetchFog(station);
      f = { station, visibilityM: v, fetchedAt: realNow };
      await db.putFog(f);
    } catch (err) {
      console.warn(JSON.stringify({ msg: 'on-demand fog failed', station, err: String(err) }));
    }
  }
  if (!f) return { station, visibilityM: null, fetchedAt: null, source: 'unavailable' };
  return { station, visibilityM: f.visibilityM, fetchedAt: f.fetchedAt, source: 'open-meteo' };
}

function riskInput(b: db.TripBundle, now: number, fog: FogDto): RiskInput {
  const t = b.trip;
  const station = stationByCode.get(t.leg1.to);
  return {
    now,
    leg1ScheduledArrival: t.leg1.scheduledArrival,
    leg1Reports: b.reports,
    visibilityM: fog.visibilityM,
    transfer: station?.transfer ?? { min: 3, mode: 6, max: 12 },
    modifiers: { ...t.modifiers, slowTransfer: t.sim.slowTransfer },
    leg2ScheduledDeparture: t.leg2.scheduledDeparture,
  };
}

function planBFor(b: db.TripBundle, input: RiskInput): TripViewDto['planB'] {
  const t = b.trip;
  const later = laterServices(t.leg2.from, t.leg2.to, t.leg2.scheduledDeparture, t.leg2.train);
  const { leg2ScheduledDeparture: _d, ...base } = input;
  const res = planB(
    base,
    later.map((l) => ({ id: l.train, departure: l.scheduledDeparture })),
  );
  const dto = (o: { id: string; pMake: number } | null): PlanBOptionDto | null => {
    if (!o) return null;
    const l = later.find((x) => x.train === o.id)!;
    return {
      train: l.train,
      trainName: l.trainName,
      departure: l.scheduledDeparture,
      arrival: l.scheduledArrival,
      pMake: o.pMake,
    };
  };
  return { recommended: dto(res.recommended), backup: dto(res.backup) };
}

function alertText(kind: NotificationKind, view: TripViewDto): { subject: string; body: string } {
  const t = view.trip;
  const route = `${t.leg1.trainName} (${t.leg1.train}) into ${stationByCode.get(t.leg1.to)?.name ?? t.leg1.to}, then ${t.leg2.trainName} (${t.leg2.train}) at ${istHHMM(t.leg2.scheduledDeparture)}`;
  const pb = view.planB.recommended;
  const planLine = pb
    ? `Plan B: ${pb.trainName} (${pb.train}) at ${istHHMM(pb.departure)}, ${Math.round(pb.pMake * 100)}% chance you make it.`
    : 'No later service today looks safe yet; we will keep watching.';
  const head: Record<NotificationKind, string> = {
    WATCH: 'Keep an eye on your connection',
    AT_RISK: `Connection AT RISK: ${view.percent}% chance you miss it`,
    ESCALATE: `Connection very likely missed (${view.percent}%)`,
    MISSED: 'Connection missed: here is your plan B',
    SAFE_AGAIN: "You're safe again",
  };
  const lines = [
    head[kind],
    '',
    route,
    view.sentence,
    kind === 'SAFE_AGAIN' ? 'Your connection looks fine again. No need to rush.' : planLine,
    `Last train update: ${Math.round(view.stalenessMin)} min ago.`,
    '',
    'RelayTrain (real Indian Railways timetable, simulated delays). To stop alerts, use the unsubscribe link below or delete the trip in the app.',
  ];
  return { subject: `RelayTrain: ${head[kind]}`, body: lines.join('\n') };
}

export interface EvaluateOptions {
  force?: boolean;
}

/** Poll the feed, assess risk, apply the alert policy, notify, and return the dashboard view. */
export async function evaluateTrip(
  id: string,
  deps: Deps = defaultDeps(),
  opts: EvaluateOptions = {},
): Promise<TripViewDto> {
  const bundle = await db.getTripBundle(id);
  if (!bundle) throw notFound('Trip');
  const realNow = deps.realNow();
  const trip = bundle.trip;
  const now = simNow(trip.sim, realNow);
  const fog = await loadFog(trip.leg1.to, trip, deps);

  const due = opts.force || trip.lastEvalAt == null || realNow - trip.lastEvalAt >= EVAL_ON_READ_MS;
  if (!trip.active || !due) {
    return buildView(bundle, now, fog);
  }

  const dto = toTripDto(trip, 'none');
  const fresh = await deps.provider.poll(dto, latestReport(bundle.reports), now);
  if (fresh.length) {
    await db.putReports(id, fresh);
    bundle.reports.push(...fresh);
  }

  const input = riskInput(bundle, now, fog);
  const risk = assessRisk(input);
  const prev = bundle.alert?.state ?? null;
  const decision = decideAlert(prev, {
    now,
    pMiss: risk.pMiss,
    certainlyMissed: risk.certainty === 'MISSED',
    stalenessMin: risk.stalenessMin,
    hasEmail: !!trip.email,
  });
  const won = await db.putAlertState(id, decision.state, bundle.alert?.version ?? null);
  const notifications = won ? decision.notifications : [];
  bundle.alert = { state: decision.state, version: (bundle.alert?.version ?? 0) + 1 };

  const evaluation: EvaluationDto = {
    at: now,
    pMiss: risk.pMiss,
    level: decision.state.level,
    patchy: decision.patchy,
    stalenessMin: risk.stalenessMin,
    slackMedianMin: risk.slackMedianMin,
    slackP10Min: risk.slackP10Min,
    slackP90Min: risk.slackP90Min,
    sigmaMin: risk.sigmaMin,
    notifications: notifications.map((n) => n.kind),
  };
  await db.putEvaluation(id, evaluation);
  bundle.evaluations.push(evaluation);

  trip.lastEvalAt = realNow;
  const leftAt = trip.leg2.scheduledDeparture + DEACTIVATE_AFTER_MIN * MIN;
  if (now > leftAt || (trip.demo && realNow - trip.createdAt > DEMO_MAX_AGE_MS))
    trip.active = false;
  await db.putTrip(trip);

  const view = buildView(bundle, now, fog);
  let sent = 0;
  for (const n of notifications) {
    const email = n.channels.includes('email');
    if (email) {
      const { subject, body } = alertText(n.kind, view);
      await publishAlert(id, subject, body);
      sent++;
    }
    emitMetrics({ AlertsSent: 1 }, { Kind: n.kind }, { tripId: id, channels: n.channels });
  }
  emitMetrics(
    { Evaluations: 1 },
    {},
    { tripId: id, level: view.level, pMiss: risk.pMiss, emailsSent: sent, patchy: decision.patchy },
  );
  emitMetrics({ PMiss: risk.pMiss }, { TripId: id.slice(0, 8) });
  return view;
}

export function buildView(bundle: db.TripBundle, now: number, fog: FogDto): TripViewDto {
  const input = riskInput(bundle, now, fog);
  const risk = assessRisk(input);
  const state: AlertState | null = bundle.alert?.state ?? null;
  const level = state?.level ?? 'SAFE';
  const last = latestReport(bundle.reports);
  const lastEval = bundle.evaluations[bundle.evaluations.length - 1];
  const sub = bundle.trip.email ? 'pending' : 'none';
  return {
    trip: toTripDto(bundle.trip, sub),
    now,
    level,
    pMiss: level === 'MISSED' ? 1 : risk.pMiss,
    percent: percent(risk.pMiss, level === 'MISSED' || risk.certainty === 'MISSED'),
    patchy: lastEval?.patchy ?? false,
    sentence: explain(risk, level),
    stalenessMin: risk.stalenessMin,
    lastReportAt: last?.at ?? null,
    lastDelayMin: risk.lastDelayMin,
    expectedArrival: risk.expectedArrival,
    expectedDeparture: risk.expectedDeparture,
    transferNeedMin: risk.transferNeedMin,
    gapMedianMin: risk.gapMedianMin,
    slackMedianMin: risk.slackMedianMin,
    slackP10Min: risk.slackP10Min,
    slackP90Min: risk.slackP90Min,
    fog,
    planB: planBFor(bundle, input),
  };
}

export async function getTripView(id: string, deps: Deps = defaultDeps()): Promise<TripViewDto> {
  const view = await evaluateTrip(id, deps);
  const bundle = await db.getTripBundle(id);
  if (bundle?.trip.subscriptionArn) {
    view.trip.emailStatus = await subscriptionStatus(bundle.trip.subscriptionArn);
  }
  return view;
}

export async function getTimeline(id: string): Promise<TimelineDto> {
  const b = await db.getTripBundle(id);
  if (!b) throw notFound('Trip');
  const t = defaultConfig.thresholds;
  return {
    reports: [...b.reports].sort((a, c) => a.at - c.at),
    evaluations: [...b.evaluations].sort((a, c) => a.at - c.at).slice(-300),
    thresholds: {
      watch: t.watch,
      atRisk: t.atRisk,
      atRiskExit: t.atRiskExit,
      escalate: t.escalate,
    },
  };
}

/** Simulation panel actions. Each one re-evaluates at once so the demo responds immediately. */
export async function applySim(
  id: string,
  req: SimRequest,
  deps: Deps = defaultDeps(),
): Promise<TripViewDto> {
  const b = await db.getTripBundle(id);
  if (!b) throw notFound('Trip');
  const trip = b.trip;
  const realNow = deps.realNow();
  const now = simNow(trip.sim, realNow);
  let sim = trip.sim;
  switch (req.action) {
    case 'delay': {
      sim = { ...sim, trueDelayMin: sim.trueDelayMin + req.value };
      // Report it at once unless the feed is silent: a silent feed hides the new delay.
      const silent = sim.silentUntil != null && now < sim.silentUntil;
      if (!silent) {
        const delayMin = Math.round(sim.trueDelayMin);
        await db.putReports(id, [{ at: now, delayMin }]);
      }
      break;
    }
    case 'silent':
      sim = { ...sim, silentUntil: req.value > 0 ? now + req.value * MIN : null };
      break;
    case 'fog':
      if (req.value && !sim.fogOverride) sim = { ...sim, fogOverride: true, fogOnAt: now };
      if (!req.value && sim.fogOverride) {
        // Time already lost in fog stays lost.
        sim = {
          ...sim,
          fogOverride: false,
          fogOnAt: null,
          trueDelayMin: Math.round(trueDelay({ leg1: trip.leg1, sim }, now)),
        };
      }
      break;
    case 'slowTransfer':
      sim = { ...sim, slowTransfer: req.value };
      break;
    case 'speed':
      sim = { ...reanchor(sim, realNow), speed: req.value };
      break;
    case 'advance':
      sim = reanchor(sim, realNow, req.value);
      break;
    case 'clear': {
      sim = {
        ...sim,
        trueDelayMin: 0,
        silentUntil: null,
        fogOverride: false,
        fogOnAt: null,
        slowTransfer: false,
      };
      await db.putReports(id, [{ at: now, delayMin: 0 }]);
      break;
    }
    case 'reset': {
      await db.deleteTripHistory(id);
      const start = trip.demo
        ? trip.leg1.scheduledArrival - DEMO_TRIP.minutesBeforeArrival * MIN
        : realNow;
      sim = initialSim(start, realNow);
      trip.active = true;
      await db.putReports(id, [{ at: start, delayMin: 0 }]);
      break;
    }
  }
  trip.sim = sim;
  await db.putTrip(trip);
  return evaluateTrip(id, deps, { force: true });
}

export async function subscribe(id: string, email: string): Promise<TripDto> {
  const b = await db.getTripBundle(id);
  if (!b) throw notFound('Trip');
  if (b.trip.subscriptionArn) await unsubscribe(b.trip.subscriptionArn);
  b.trip.email = email;
  b.trip.subscriptionArn = await subscribeEmail(id, email);
  await db.putTrip(b.trip);
  return toTripDto(b.trip, 'pending');
}

export async function unsubscribeTrip(id: string): Promise<TripDto> {
  const b = await db.getTripBundle(id);
  if (!b) throw notFound('Trip');
  await unsubscribe(b.trip.subscriptionArn);
  b.trip.email = null;
  b.trip.subscriptionArn = null;
  await db.putTrip(b.trip);
  return toTripDto(b.trip, 'none');
}

export async function deleteTrip(id: string): Promise<void> {
  const b = await db.getTripBundle(id);
  if (!b) throw notFound('Trip');
  await unsubscribe(b.trip.subscriptionArn);
  await db.deleteTrip(id);
}
