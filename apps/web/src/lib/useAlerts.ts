import type { NotificationKind, TimelineDto, TripViewDto } from '@fogmode/shared';
import { useEffect, useRef } from 'react';
import { useToast } from '../components/Toasts';
import { hhmm } from './format';

const copy: Record<NotificationKind, { title: string; tone: 'safe' | 'watch' | 'risk' }> = {
  WATCH: { title: 'Keep an eye on your connection', tone: 'watch' },
  AT_RISK: { title: 'Your connection is at risk', tone: 'risk' },
  ESCALATE: { title: "You'll very likely miss it", tone: 'risk' },
  MISSED: { title: 'Connection missed: take plan B', tone: 'risk' },
  SAFE_AGAIN: { title: "You're safe again", tone: 'safe' },
};

/** Turn new alert decisions from the timeline into an in-app toast and a browser notification. */
export function useAlerts(timeline: TimelineDto | undefined, view: TripViewDto | undefined) {
  const toast = useToast();
  const seen = useRef<number | null>(null);
  useEffect(() => {
    if (!timeline || !view) return;
    const evals = timeline.evaluations;
    const lastAt = evals[evals.length - 1]?.at ?? 0;
    if (seen.current === null) {
      seen.current = lastAt; // don't replay history on first load
      return;
    }
    const fresh = evals.filter((e) => e.at > seen.current! && e.notifications.length > 0);
    seen.current = Math.max(seen.current, lastAt);
    for (const e of fresh) {
      for (const kind of e.notifications) {
        const c = copy[kind];
        const pb = view.planB.recommended;
        const body =
          kind === 'SAFE_AGAIN'
            ? 'Your connection looks fine again.'
            : pb
              ? `${Math.round(e.pMiss * 100)}% chance you miss it. Plan B: ${pb.train} at ${hhmm(pb.departure)}.`
              : `${Math.round(e.pMiss * 100)}% chance you miss it.`;
        toast({ title: c.title, body, tone: c.tone });
        if (
          'Notification' in window &&
          Notification.permission === 'granted' &&
          document.visibilityState !== 'visible'
        ) {
          new Notification(`RelayTrain: ${c.title}`, {
            body,
            icon: '/favicon.svg',
            tag: `fogmode-${kind}`,
          });
        }
      }
    }
  }, [timeline, view, toast]);
}
