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

/** A station as the web app knows it: the API's StationDto plus search and board details. */
export interface Station extends StationDto {
  state: string;
  /** Regular trains that stop here (busier stations rank higher in search). */
  trains: number;
  /** One of the major hubs on the nationwide fog board. */
  hub: boolean;
}
type StationRow = [string, string, number, number, string, number, 0 | 1];

const post = (body?: unknown): RequestInit => ({
  method: 'POST',
  body: JSON.stringify(body ?? {}),
});

export const api = {
  /** Every station in India (a static file served with the site, ~140 KB gzipped). */
  stations: async (): Promise<Station[]> => {
    const res = await fetch('/stations.json');
    if (!res.ok) throw new ApiError(res.status, 'HTTP', "Couldn't load stations");
    const rows = (await res.json()) as StationRow[];
    return rows.map(([code, name, lat, lon, state, trains, hub]) => ({
      code,
      name,
      lat,
      lon,
      state,
      trains,
      hub: hub === 1,
      // Unused on the web (the API owns transfer estimates); kept so it is a full StationDto.
      transfer: { min: 3, mode: 5, max: 9 },
    }));
  },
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
