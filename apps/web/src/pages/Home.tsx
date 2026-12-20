import type { TrainDto } from '@fogmode/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowRightLeft, Loader2, Sparkles } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shell } from '../components/Chrome';
import { Picker } from '../components/Picker';
import { api, ApiError } from '../lib/api';
import { useStations } from '../lib/useStations';

const stop = (t: TrainDto, code: string) => t.stops.find((s) => s.station === code);

export function Home() {
  const nav = useNavigate();
  const stations = useStations();
  const [showForm, setShowForm] = useState(false);
  const [from, setFrom] = useState<string | null>(null);
  const [change, setChange] = useState<string | null>(null);
  const [train1, setTrain1] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [train2, setTrain2] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [assist, setAssist] = useState(false);

  const leg1Trains = useQuery({
    queryKey: ['trains', from, change],
    queryFn: () => api.trains(from!, change!),
    enabled: !!from && !!change,
  });
  const leg2Trains = useQuery({
    queryKey: ['trains', change, to],
    queryFn: () => api.trains(change!, to!),
    enabled: !!change && !!to,
  });

  const create = useMutation({
    mutationFn: api.createTrip,
    onSuccess: (trip) => nav(`/trip/${trip.id}`),
  });
  const startDemo = () =>
    create.mutate({
      leg1: { train: '90101', from: 'GZB', change: 'NDLS' },
      leg2: { train: '90201', to: 'PNP' },
      demo: true,
      ...(email ? { email } : {}),
    });

  const stationOptions = (stations.data ?? []).map((s) => ({
    value: s.code,
    label: s.name,
    hint: s.code,
  }));
  const trainOptions = (list: TrainDto[] | undefined, at: string | null, field: 'dep' | 'arr') =>
    (list ?? []).map((t) => ({
      value: t.number,
      label: `${t.number} ${t.name}`,
      hint: at ? (stop(t, at)?.[field] ?? undefined) : undefined,
    }));

  const ready = from && change && train1 && to && train2;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    create.mutate({
      leg1: { train: train1, from, change },
      leg2: { train: train2, to },
      modifiers: { luggage: assist, elders: assist },
      demo: false,
      ...(email ? { email } : {}),
    });
  };
  const err =
    create.error instanceof ApiError
      ? create.error.message
      : create.error
        ? 'Something went wrong. Please retry.'
        : null;

  return (
    <Shell>
      <div className="lg:grid lg:flex-1 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-start lg:gap-16 lg:pt-16">
        <section className="pt-8 pb-6 lg:sticky lg:top-16 lg:pt-6">
          <h1 className="text-[40px] leading-[1.05] font-extrabold tracking-[-0.03em] text-ink sm:text-[52px] lg:text-[72px]">
            Know before you run.
          </h1>
          <p className="mt-4 max-w-[36ch] text-[17px] leading-relaxed text-haze lg:mt-6 lg:text-xl">
            Two trains home and the first one is late in the fog? FOG MODE tells you honestly if
            you'll make the change, and what to take if you won't.
          </p>
        </section>

        <div className="flex flex-col lg:rounded-3xl lg:border lg:border-white/10 lg:bg-white/[0.03] lg:p-8 lg:backdrop-blur-sm">
          <button
            type="button"
            onClick={startDemo}
            disabled={create.isPending}
            className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-ink text-[17px] font-semibold text-night transition-transform active:scale-[0.98] disabled:opacity-70"
            data-testid="demo-button"
          >
            {create.isPending ? (
              <Loader2 className="animate-spin" size={20} aria-hidden="true" />
            ) : (
              <Sparkles size={20} aria-hidden="true" />
            )}
            Try a demo trip
          </button>
          <p className="mt-2 text-center text-sm text-haze">
            Ghaziabad → New Delhi → Panipat, with a 15-minute change.
          </p>

          {err && (
            <p role="alert" className="mt-4 rounded-xl bg-missed/15 p-3 text-sm text-red-200">
              {err}
            </p>
          )}

          {!showForm ? (
            <button
              type="button"
              onClick={() => setShowForm(true)}
              className="mt-6 flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-white/15 text-[15px] font-medium text-ink"
            >
              <ArrowRightLeft size={18} aria-hidden="true" /> Set up my own trip
            </button>
          ) : (
            <form onSubmit={submit} className="mt-8 space-y-4" aria-labelledby="setup-h">
              <h2 id="setup-h" className="text-xl font-bold text-ink">
                Your two trains
              </h2>
              {stations.isError && (
                <p role="alert" className="text-sm text-red-200">
                  Couldn't load stations.{' '}
                  <button type="button" className="underline" onClick={() => stations.refetch()}>
                    Retry
                  </button>
                </p>
              )}
              <Picker
                label="Starting from"
                placeholder="Choose a station"
                options={stationOptions}
                value={from}
                onChange={(v) => {
                  setFrom(v);
                  setTrain1(null);
                }}
                testId="pick-from"
              />
              <Picker
                label="Changing trains at"
                placeholder="Choose a station"
                options={stationOptions.filter((o) => o.value !== from)}
                value={change}
                onChange={(v) => {
                  setChange(v);
                  setTrain1(null);
                  setTrain2(null);
                }}
                testId="pick-change"
              />
              <Picker
                label="First train"
                placeholder={
                  from && change
                    ? leg1Trains.data?.length === 0
                      ? 'No sample train on this route'
                      : 'Choose a train'
                    : 'Pick both stations first'
                }
                options={trainOptions(leg1Trains.data, from, 'dep')}
                value={train1}
                onChange={setTrain1}
                disabled={!leg1Trains.data?.length}
                testId="pick-train1"
              />
              <Picker
                label="Going to"
                placeholder="Choose a station"
                options={stationOptions.filter((o) => o.value !== change)}
                value={to}
                onChange={(v) => {
                  setTo(v);
                  setTrain2(null);
                }}
                testId="pick-to"
              />
              <Picker
                label="Onward train"
                placeholder={
                  change && to
                    ? leg2Trains.data?.length === 0
                      ? 'No sample train on this route'
                      : 'Choose a train'
                    : 'Pick the stations first'
                }
                options={trainOptions(leg2Trains.data, change, 'dep')}
                value={train2}
                onChange={setTrain2}
                disabled={!leg2Trains.data?.length}
                testId="pick-train2"
              />
              <label className="flex min-h-12 items-center justify-between gap-3 rounded-xl bg-white/[0.04] px-3.5">
                <span className="text-[15px] text-ink">Luggage or travelling with elders</span>
                <input
                  type="checkbox"
                  checked={assist}
                  onChange={(e) => setAssist(e.target.checked)}
                  className="size-5 accent-amber-400"
                />
              </label>
              <div>
                <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-haze">
                  Email for alerts (optional)
                </label>
                <input
                  id="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="min-h-12 w-full rounded-xl border border-white/10 bg-white/[0.05] px-3.5 text-[15px] text-ink placeholder:text-haze"
                />
                <p className="mt-1.5 text-xs text-haze">
                  Used only to send this trip's alerts. Unsubscribe in one tap, or delete the trip.
                </p>
              </div>
              <button
                type="submit"
                disabled={!ready || create.isPending}
                className="min-h-14 w-full rounded-2xl bg-ink text-[17px] font-semibold text-night disabled:opacity-40"
              >
                Watch my connection
              </button>
            </form>
          )}
        </div>
      </div>
    </Shell>
  );
}
