import type { TrainDto } from '@fogmode/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowDown, BellRing, CloudFog, Loader2, Route, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shell } from '../components/Chrome';
import { INTRO_S, shouldPlay } from '../components/Intro';
import { LineWeather } from '../components/LineWeather';
import { GhostButton, PrimaryButton } from '../components/ui/buttons';
import { HeroParallax, type ParallaxCard } from '../components/ui/hero-parallax';
import { Picker } from '../components/Picker';
import { api, ApiError } from '../lib/api';
import { useStations } from '../lib/useStations';

const stop = (t: TrainDto, code: string) => t.stops.find((s) => s.station === code);

const card = (n: number, title: string, caption: string): ParallaxCard => ({
  title,
  caption,
  link: '#setup',
  thumbnail: `/parallax/${String(n).padStart(2, '0')}.jpg`,
  fit: n === 11 || n === 14 ? 'screen' : 'panel',
});

/** Real RelayTrain screens, captured from the demo trip. */
const cards: ParallaxCard[] = [
  card(1, 'Safe', 'A 4% chance you miss it. Relax, you should make your change.'),
  card(2, 'Your two trains, live', 'Delays and your change time, side by side.'),
  card(3, 'Fog at the change station', 'Live visibility from Open-Meteo, in metres.'),
  card(4, 'Plan B, worked out early', 'The next train you can still catch, and the odds.'),
  card(5, 'Demo mode', 'Play the railway: add delay, cut updates, roll in fog.'),
  card(6, 'Watch', 'The odds are slipping. We keep an eye on it for you.'),
  card(7, 'When updates go quiet', 'No news from the train is treated as news.'),
  card(8, 'At risk', 'Be ready to move fast, or take plan B.'),
  card(9, 'How the risk moved', 'Every check, and when we chose to alert you.'),
  card(10, 'Alerts that respect you', 'Email or this device, only when it matters.'),
  card(11, 'Made for the platform', 'One glance on your phone tells you what to do.'),
  card(12, 'Any two-train trip', 'Pick your stations and trains in seconds.'),
  card(13, 'Plan B when it counts', 'When the change is lost, the next move is ready.'),
  card(14, 'On a laptop too', 'The whole picture on a wider screen.'),
  card(15, 'Fog rolls in', 'Low visibility slows trains, and the odds move.'),
];

const points = [
  { icon: Route, text: 'Tell us your two trains and where you change.' },
  { icon: CloudFog, text: 'We watch delays and fog, and work out your real odds.' },
  { icon: BellRing, text: 'We alert you early, with a plan B, only when it matters.' },
];

/** Old city names people still search by. */
const FORMER: Record<string, string> = {
  Bengaluru: 'bangalore',
  Thiruvananthapuram: 'trivandrum',
  Visakhapatnam: 'vizag vishakapatnam',
  Gurugram: 'gurgaon',
  Mysuru: 'mysore',
  Kozhikode: 'calicut',
  Prayagraj: 'allahabad',
  Mumbai: 'bombay',
  Chennai: 'madras',
  Kolkata: 'calcutta',
  'Pt. Deen Dayal Upadhyaya': 'mughal sarai ddu',
};
const formerNames = (name: string) =>
  Object.entries(FORMER)
    .filter(([now]) => name.includes(now))
    .map(([, old]) => old)
    .join(' ');

export function Home() {
  const nav = useNavigate();
  const stations = useStations();
  const [entranceDelay] = useState(() => (shouldPlay() ? INTRO_S - 0.9 : 0.1));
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
      leg1: { train: '12815', from: 'GZB', change: 'NDLS' },
      leg2: { train: '12005', to: 'PNP' },
      demo: true,
      ...(email ? { email } : {}),
    });

  const stationOptions = useMemo(
    () =>
      [...(stations.data ?? [])]
        .sort((a, b) => b.trains - a.trains)
        .map((s) => ({
          value: s.code,
          label: s.name,
          hint: s.state ? `${s.code} · ${s.state}` : s.code,
          keywords: formerNames(s.name),
        })),
    [stations.data],
  );
  const hubs = useMemo(() => (stations.data ?? []).filter((s) => s.hub), [stations.data]);
  const trainOptions = (list: TrainDto[] | undefined, at: string | null, field: 'dep' | 'arr') =>
    (list ?? []).map((t) => ({
      value: t.number,
      label: `${t.number} ${t.name}`,
      hint: at ? (stop(t, at)?.[field] ?? undefined) : undefined,
    }));

  const openForm = () =>
    document.getElementById('setup')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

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
    <Shell wide>
      {/* Clips the tilted cards (preserve-3d stops the parallax clipping itself) and lets the last row sink into the page. */}
      <div className="overflow-hidden [mask-image:linear-gradient(to_bottom,black_72%,transparent_98%)]">
        <HeroParallax products={cards}>
          <motion.h1
            initial={{ opacity: 0, filter: 'blur(14px)', y: 12 }}
            animate={{ opacity: 1, filter: 'blur(0px)', y: 0 }}
            transition={{ duration: 1.1, delay: entranceDelay, ease: [0.2, 0.7, 0.2, 1] }}
            className="max-w-[14ch] text-[44px] leading-[1.02] font-extrabold tracking-[-0.035em] text-ink sm:text-6xl md:text-7xl lg:text-8xl"
          >
            Know before you run.
          </motion.h1>
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: entranceDelay + 0.35, ease: [0.2, 0.7, 0.2, 1] }}
          >
            <p className="mt-6 max-w-[40ch] text-[17px] leading-relaxed text-haze md:text-xl">
              Two trains home and the first one is late in the fog? RelayTrain tells you honestly if
              you'll make the change, and what to take if you won't.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <PrimaryButton
                type="button"
                onClick={startDemo}
                disabled={create.isPending}
                data-testid="demo-button"
              >
                {create.isPending ? (
                  <Loader2 className="animate-spin" size={20} aria-hidden="true" />
                ) : (
                  <Sparkles size={20} aria-hidden="true" />
                )}
                Try a demo trip
              </PrimaryButton>
              <GhostButton type="button" onClick={openForm}>
                <ArrowDown size={18} aria-hidden="true" /> Set up my own trip
              </GhostButton>
            </div>
            <p className="mt-3 text-sm text-haze">
              Demo: Ghaziabad → New Delhi → Panipat, with a 15-minute change.
            </p>
            {err && (
              <p
                role="alert"
                className="mt-4 max-w-md rounded-xl bg-missed/15 p-3 text-sm text-red-200"
              >
                {err}
              </p>
            )}
          </motion.div>
        </HeroParallax>
      </div>

      <section
        id="setup"
        className="mx-auto grid w-full max-w-md scroll-mt-6 gap-10 px-4 pt-16 sm:max-w-2xl sm:px-6 lg:max-w-6xl lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-16 lg:px-10 lg:pt-24"
      >
        <div className="lg:sticky lg:top-10 lg:self-start">
          <h2 className="text-3xl font-extrabold tracking-[-0.02em] text-ink md:text-5xl">
            Watch your own connection.
          </h2>
          <ul className="mt-8 space-y-5">
            {points.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/[0.06] text-amber-300">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <span className="pt-2 text-[16px] leading-relaxed text-haze">{text}</span>
              </li>
            ))}
          </ul>
          <LineWeather stations={hubs} />
        </div>
        <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-5 backdrop-blur-sm sm:p-8">
          <form onSubmit={submit} className="space-y-4" aria-labelledby="setup-h">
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
                    ? 'No direct train between these stations'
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
                    ? 'No direct train between these stations'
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
            <PrimaryButton type="submit" disabled={!ready || create.isPending} className="w-full">
              Watch my connection
            </PrimaryButton>
          </form>
        </div>
      </section>
    </Shell>
  );
}
