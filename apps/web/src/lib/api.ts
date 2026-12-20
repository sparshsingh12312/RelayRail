import type {
  CreateTripRequest,
  SimRequest,
  StationDto,
  TimelineDto,
  TrainDto,
  TripDto,
  TripViewDto,
} from '@fogmode/shared';

export const API_URL =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: init?.body ? { 'content-type': 'application/json' } : undefined,
    });
  } catch {
    throw new ApiError(0, 'NETWORK', "Can't reach RelayTrain. Check your connection and retry.");
  }
  if (res.status === 204) return undefined as T;
  const body = (await res.json().catch(() => ({}))) as {
    error?: { code: string; message: string };
  };
  if (!res.ok) {
    throw new ApiError(
      res.status,
      body.error?.code ?? 'HTTP',
      body.error?.message ?? `Request failed (${res.status})`,
    );
  }
  return body as T;
}

const post = (body?: unknown): RequestInit => ({
  method: 'POST',
  body: JSON.stringify(body ?? {}),
});

export const api = {
  stations: () => call<{ stations: StationDto[] }>('/stations').then((r) => r.stations),
  trains: (from?: string, to?: string) => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    return call<{ trains: TrainDto[] }>(`/trains?${q}`).then((r) => r.trains);
  },
  createTrip: (req: CreateTripRequest) =>
    call<{ trip: TripDto }>('/trips', post(req)).then((r) => r.trip),
  trip: (id: string) => call<TripViewDto>(`/trips/${id}`),
  timeline: (id: string) => call<TimelineDto>(`/trips/${id}/timeline`),
  sim: (id: string, req: SimRequest) => call<TripViewDto>(`/trips/${id}/sim`, post(req)),
  evaluate: (id: string) => call<TripViewDto>(`/trips/${id}/evaluate`, post()),
  subscribe: (id: string, email: string) =>
    call<{ trip: TripDto }>(`/trips/${id}/subscribe`, post({ email })).then((r) => r.trip),
  unsubscribe: (id: string) =>
    call<{ trip: TripDto }>(`/trips/${id}/subscribe`, { method: 'DELETE' }).then((r) => r.trip),
  deleteTrip: (id: string) => call<void>(`/trips/${id}`, { method: 'DELETE' }),
};
