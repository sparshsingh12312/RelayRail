import { WifiOff } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

/** Fog drifting over the page. Denser when visibility is low; off for reduced motion via CSS. */
export function FogLayer({ visibilityM }: { visibilityM: number | null | undefined }) {
  const v = visibilityM ?? 3000;
  const opacity = v >= 1000 ? 0.35 : v >= 500 ? 0.6 : v >= 200 ? 0.85 : 1;
  return (
    <>
      <div className="fog-layer" style={{ opacity }} aria-hidden="true" />
      <div className="fog-layer slow" style={{ opacity: opacity * 0.8 }} aria-hidden="true" />
    </>
  );
}

export function OfflineBanner() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  if (online) return null;
  return (
    <div
      role="alert"
      className="sticky top-0 z-40 flex items-center justify-center gap-2 bg-missed px-3 py-2 text-sm font-medium text-white"
    >
      <WifiOff size={16} aria-hidden="true" /> You're offline. Showing the last known status.
    </div>
  );
}

export function Shell({
  children,
  visibilityM,
  wide = false,
}: {
  children: ReactNode;
  visibilityM?: number | null;
  /** Let the page content run edge to edge (header and footer stay in the column). */
  wide?: boolean;
}) {
  const column = 'mx-auto w-full max-w-md px-4 sm:max-w-2xl sm:px-6 lg:max-w-6xl lg:px-10';
  return (
    <div className="relative min-h-dvh overflow-x-hidden">
      <FogLayer visibilityM={visibilityM} />
      <OfflineBanner />
      <div className={`relative z-10 flex min-h-dvh flex-col pb-10 ${wide ? '' : column}`}>
        <header
          className={`flex items-center justify-between py-4 lg:py-6 ${wide ? `${column} absolute inset-x-0 top-0 z-30` : ''}`}
        >
          <Link
            to="/"
            className="flex min-h-11 items-center gap-2 text-[17px] font-extrabold tracking-tight text-ink"
          >
            <img src="/favicon.svg" alt="" className="size-7" /> RelayTrain
          </Link>
          <span className="rounded-full bg-white/[0.06] px-3 py-1 text-xs text-haze">
            Simulated delays
          </span>
        </header>
        <main className="flex flex-1 flex-col">{children}</main>
        <footer className={`mt-10 space-y-1 ${wide ? column : 'max-w-3xl'}`}>
          <div className="max-w-3xl space-y-1 text-xs leading-relaxed text-haze lg:mt-16 lg:border-t lg:border-white/10 lg:pt-6">
            <p>
              Real Indian Railways timetable from{' '}
              <a
                className="underline underline-offset-2"
                href="https://github.com/datameet/railways"
                target="_blank"
                rel="noreferrer"
              >
                DataMeet
              </a>{' '}
              (CC0, a 2016 snapshot, so some times may have changed). Train delays are simulated:
              India has no public live running-status API, and we don't scrape one.
            </p>
            <p>
              Visibility data by{' '}
              <a
                className="underline underline-offset-2"
                href="https://open-meteo.com/"
                target="_blank"
                rel="noreferrer"
              >
                Open-Meteo.com
              </a>{' '}
              (CC BY 4.0). Built on AWS.
            </p>
          </div>
        </footer>
      </div>
    </div>
  );
}
