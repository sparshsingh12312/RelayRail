import type { SimRequest, TripViewDto } from '@fogmode/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BellRing, Mail, RefreshCw, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Shell } from '../components/Chrome';
import { DecisionChart } from '../components/DecisionChart';
import { FogCard } from '../components/FogCard';
import { Freshness } from '../components/Freshness';
import { Gauge } from '../components/Gauge';
import { LegTimeline } from '../components/LegTimeline';
import { PlanBCard } from '../components/PlanBCard';
import { RouteMap } from '../components/RouteMap';
import { SimPanel } from '../components/SimPanel';
import { WeatherCard } from '../components/WeatherCard';
import { api, ApiError } from '../lib/api';
import { levelAdvice } from '../lib/format';
import { useAlerts } from '../lib/useAlerts';
import { useStations } from '../lib/useStations';

const POLL_MS = 15_000;

function Skeleton() {
  return (
    <div className="space-y-4 pt-4" aria-busy="true" aria-label="Loading your trip">
      <div className="skeleton mx-auto h-40 w-64" />
      <div className="skeleton mx-auto h-8 w-48" />
      <div className="skeleton h-48" />
      <div className="skeleton h-20" />
    </div>
  );
}

function EmailBox({ view }: { view: TripViewDto }) {
  const qc = useQueryClient();
  const [email, setEmail] = useState('');
  const sub = useMutation({
    mutationFn: (e: string) => api.subscribe(view.trip.id, e),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['trip', view.trip.id] }),
  });
  const unsub = useMutation({
    mutationFn: () => api.unsubscribe(view.trip.id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['trip', view.trip.id] }),
  });
  const [perm, setPerm] = useState(() =>
    'Notification' in window ? Notification.permission : 'denied',
  );
  const t = view.trip;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (email) sub.mutate(email);
  };
  return (
    <section aria-labelledby="alerts-h" className="rounded-2xl bg-white/[0.04] p-4">
      <h2 id="alerts-h" className="flex items-center gap-2 text-[15px] font-semibold text-ink">
        <Mail size={18} aria-hidden="true" /> Alerts
      </h2>
      {t.email ? (
        <div className="mt-2 text-sm text-haze">
          <p>
            Emails go to <span className="text-ink">{t.email}</span>.{' '}
            {t.emailStatus === 'confirmed'
              ? 'Confirmed.'
              : 'Confirm the email from AWS Notifications in your inbox to start receiving them.'}
          </p>
          <button
            type="button"
            onClick={() => unsub.mutate()}
            className="mt-1 min-h-11 underline underline-offset-4 hover:text-ink"
          >
            Unsubscribe
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-2 flex gap-2">
          <label htmlFor="alert-email" className="sr-only">
            Email for alerts
          </label>
          <input
            id="alert-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email me if it's at risk"
            className="min-h-11 min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[0.05] px-3 text-[15px] text-ink placeholder:text-haze"
          />
          <button
            type="submit"
            disabled={sub.isPending}
            className="min-h-11 rounded-xl bg-ink px-4 text-sm font-semibold text-night"
          >
            Email me
          </button>
        </form>
      )}
      {sub.error && (
        <p role="alert" className="mt-2 text-sm text-red-200">
          {(sub.error as ApiError).message}
        </p>
      )}
      {perm !== 'granted' && 'Notification' in window && perm !== 'denied' && (
        <button
          type="button"
          onClick={() => Notification.requestPermission().then(setPerm)}
          className="mt-2 flex min-h-11 items-center gap-2 text-sm text-haze underline underline-offset-4 hover:text-ink"
        >
          <Bell size={16} aria-hidden="true" /> Also alert me on this device
        </button>
      )}
      {perm === 'granted' && (
        <p className="mt-2 flex items-center gap-2 text-sm text-haze">
          <BellRing size={16} aria-hidden="true" /> Device alerts are on.
        </p>
      )}
      <p className="mt-2 text-xs text-haze">
        Your email is used only for this trip's alerts and is removed when you delete the trip.
      </p>
    </section>
  );
}

export function Trip() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const stations = useStations();
  const trip = useQuery({
    queryKey: ['trip', id],
    queryFn: () => api.trip(id),
    refetchInterval: POLL_MS,
    retry: (n, e) => !(e instanceof ApiError && e.status === 404) && n < 2,
  });
  const timeline = useQuery({
    queryKey: ['timeline', id],
    queryFn: () => api.timeline(id),
    refetchInterval: POLL_MS,
    enabled: trip.isSuccess,
  });
  useAlerts(timeline.data, trip.data);

  const onView = (v: TripViewDto) => {
    qc.setQueryData(['trip', id], v);
    void qc.invalidateQueries({ queryKey: ['timeline', id] });
  };
  const sim = useMutation({ mutationFn: (req: SimRequest) => api.sim(id, req), onSuccess: onView });
  const evaluate = useMutation({ mutationFn: () => api.evaluate(id), onSuccess: onView });
  const del = useMutation({ mutationFn: () => api.deleteTrip(id), onSuccess: () => nav('/') });

  if (trip.isPending) {
    return (
      <Shell>
        <Skeleton />
      </Shell>
    );
  }
  if (trip.isError) {
    const notFound = trip.error instanceof ApiError && trip.error.status === 404;
    return (
      <Shell>
        <div className="pt-16 text-center">
          <h1 className="text-2xl font-bold text-ink">
            {notFound ? 'This trip no longer exists' : "Couldn't load your trip"}
          </h1>
          <p className="mt-2 text-haze">
            {notFound ? 'It may have been deleted. Start a new one.' : trip.error.message}
          </p>
          {notFound ? (
            <Link
              to="/"
              className="mt-6 inline-flex min-h-12 items-center rounded-2xl bg-ink px-6 font-semibold text-night"
            >
              Start a trip
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => trip.refetch()}
              className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-2xl bg-ink px-6 font-semibold text-night"
            >
              <RefreshCw size={18} aria-hidden="true" /> Retry
            </button>
          )}
        </div>
      </Shell>
    );
  }

  const v = trip.data;
  const routeStations = [
    { code: v.trip.leg1.from, role: 'Start' },
    { code: v.trip.leg1.to, role: 'Change' },
    { code: v.trip.leg2.to, role: 'Destination' },
  ].flatMap(({ code, role }) => {
    const station = stations.data?.find((s) => s.code === code);
    return station ? [{ station, role }] : [];
  });
  const busy = sim.isPending || evaluate.isPending;
  const simErr = (sim.error ?? evaluate.error) as ApiError | null;
  return (
    <Shell visibilityM={v.fog.visibilityM}>
      <div
        className="space-y-5 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start lg:gap-10 lg:space-y-0 lg:pt-4"
        data-testid="dashboard"
        data-level={v.level}
      >
        <div className="space-y-5 lg:sticky lg:top-6 lg:rounded-3xl lg:border lg:border-white/10 lg:bg-white/[0.03] lg:p-6">
          <Gauge level={v.level} percent={v.percent} sentence={v.sentence} />
          <p className="text-center text-[15px] font-medium text-ink">{levelAdvice[v.level]}</p>
          <Freshness stalenessMin={v.stalenessMin} patchy={v.patchy} />
          {v.level !== 'SAFE' && <PlanBCard planB={v.planB} level={v.level} />}
        </div>
        <div className="space-y-5">
          <LegTimeline view={v} stationName={stations.name} />
          <FogCard fog={v.fog} stationName={stations.name(v.trip.leg1.to)} />
          {routeStations.length === 3 && (
            <>
              <RouteMap stops={routeStations} route highlight={v.trip.leg1.to} className="h-80" />
              <WeatherCard stations={routeStations} changeCode={v.trip.leg1.to} />
            </>
          )}
          {v.level === 'SAFE' && <PlanBCard planB={v.planB} level={v.level} />}
          <EmailBox view={v} />
          {v.trip.demo && (
            <SimPanel
              view={v}
              busy={busy}
              onSim={(r) => sim.mutate(r)}
              onEvaluate={() => evaluate.mutate()}
            />
          )}
          {simErr && (
            <p role="alert" className="rounded-xl bg-missed/15 p-3 text-sm text-red-200">
              {simErr.message}
            </p>
          )}
          {timeline.data && timeline.data.evaluations.length > 1 && (
            <DecisionChart timeline={timeline.data} />
          )}
          {!v.trip.active && (
            <p className="text-center text-sm text-haze">
              This trip has ended, so we've stopped checking it.
            </p>
          )}
          <button
            type="button"
            onClick={() => {
              if (window.confirm('Delete this trip and your email? This cannot be undone.'))
                del.mutate();
            }}
            className="mx-auto flex min-h-11 items-center gap-2 text-sm text-haze underline underline-offset-4 hover:text-ink"
          >
            <Trash2 size={16} aria-hidden="true" /> Delete this trip
          </button>
        </div>
      </div>
    </Shell>
  );
}
