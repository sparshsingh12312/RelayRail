import { z } from 'zod';

export const stationCode = z.string().regex(/^[A-Z]{2,5}$/, 'station code');
export const trainNumber = z.string().regex(/^\d{5}$/, 'train number');

export const createTripSchema = z
  .object({
    leg1: z.object({ train: trainNumber, from: stationCode, change: stationCode }),
    leg2: z.object({ train: trainNumber, to: stationCode }),
    email: z.email().max(254).optional(),
    modifiers: z
      .object({ luggage: z.boolean().optional(), elders: z.boolean().optional() })
      .default({}),
    demo: z.boolean().default(false),
  })
  .strict();
export type CreateTripRequest = z.input<typeof createTripSchema>;

export const simSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('delay'), value: z.number().int().min(-30).max(120) }),
  z.object({ action: z.literal('silent'), value: z.number().int().min(0).max(120) }),
  z.object({ action: z.literal('fog'), value: z.boolean() }),
  z.object({ action: z.literal('slowTransfer'), value: z.boolean() }),
  z.object({ action: z.literal('speed'), value: z.union([z.literal(1), z.literal(10)]) }),
  z.object({ action: z.literal('advance'), value: z.number().int().min(1).max(120) }),
  z.object({ action: z.literal('clear') }),
  z.object({ action: z.literal('reset') }),
]);
export type SimRequest = z.infer<typeof simSchema>;
export type SimAction = SimRequest['action'];

export const subscribeSchema = z.object({ email: z.email().max(254) }).strict();
export type SubscribeRequest = z.infer<typeof subscribeSchema>;

export const trainsQuerySchema = z.object({
  from: stationCode.optional(),
  to: stationCode.optional(),
});
