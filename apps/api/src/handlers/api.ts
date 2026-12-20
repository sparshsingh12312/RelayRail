import { hubs, trainsBetween } from '@fogmode/data';
import { createTripSchema, simSchema, subscribeSchema, trainsQuerySchema } from '@fogmode/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { z } from 'zod';
import { HttpError } from '../errors';
import { json, parseBody, toErrorResult, type Result } from '../http';
import * as svc from '../service';

const tripId = z.uuid();

type Route = (event: APIGatewayProxyEventV2, params: Record<string, string>) => Promise<Result>;

const routes: Record<string, Route> = {
  // The full list (7,000+ stations) is a static file on the web app; this lists the major hubs.
  'GET /stations': async () => json(200, { stations: hubs, sample: false }),
  'GET /trains': async (e) => {
    const q = trainsQuerySchema.parse(e.queryStringParameters ?? {});
    if (!q.from || !q.to) throw new HttpError(400, 'VALIDATION', 'Give both from and to');
    // Only the two stops asked about: a long-distance train can have 100+ stops.
    const trains = trainsBetween(q.from, q.to).map((t) => ({
      ...t,
      stops: t.stops.filter((s) => s.station === q.from || s.station === q.to),
    }));
    return json(200, { trains, sample: false });
  },
  'POST /trips': async (e) => {
    const req = createTripSchema.parse(parseBody(e));
    return json(201, { trip: await svc.createTrip(req) });
  },
  'GET /trips/{id}': async (_e, p) => json(200, await svc.getTripView(tripId.parse(p.id))),
  'DELETE /trips/{id}': async (_e, p) => {
    await svc.deleteTrip(tripId.parse(p.id));
    return json(204, undefined);
  },
  'GET /trips/{id}/timeline': async (_e, p) => json(200, await svc.getTimeline(tripId.parse(p.id))),
  'POST /trips/{id}/sim': async (e, p) =>
    json(200, await svc.applySim(tripId.parse(p.id), simSchema.parse(parseBody(e)))),
  'POST /trips/{id}/evaluate': async (_e, p) =>
    json(200, await svc.evaluateTrip(tripId.parse(p.id), svc.defaultDeps(), { force: true })),
  'POST /trips/{id}/subscribe': async (e, p) => {
    const { email } = subscribeSchema.parse(parseBody(e));
    return json(200, { trip: await svc.subscribe(tripId.parse(p.id), email) });
  },
  'DELETE /trips/{id}/subscribe': async (_e, p) =>
    json(200, { trip: await svc.unsubscribeTrip(tripId.parse(p.id)) }),
};

export const handler = async (event: APIGatewayProxyEventV2): Promise<Result> => {
  const started = Date.now();
  try {
    const route = routes[event.routeKey];
    if (!route) throw new HttpError(404, 'NOT_FOUND', 'No such route');
    return await route(event, (event.pathParameters ?? {}) as Record<string, string>);
  } catch (err) {
    return toErrorResult(err);
  } finally {
    console.log(
      JSON.stringify({ msg: 'request', route: event.routeKey, ms: Date.now() - started }),
    );
  }
};
