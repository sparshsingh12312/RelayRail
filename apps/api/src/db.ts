import { randomUUID } from 'node:crypto';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  BatchWriteCommand,
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  type QueryCommandInput,
} from '@aws-sdk/lib-dynamodb';
import type { AlertState } from '@fogmode/engine';
import type { DelayReportDto, EvaluationDto, LegDto, SimStateDto } from '@fogmode/shared';

export const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  marshallOptions: { removeUndefinedValues: true },
});
const table = (): string => {
  const t = process.env.TABLE_NAME;
  if (!t) throw new Error('TABLE_NAME is not set');
  return t;
};

const DAY = 86_400;
const nowSec = (): number => Math.floor(Date.now() / 1000);
const pad = (n: number): string => String(Math.max(0, Math.round(n))).padStart(14, '0');

export interface TripRecord {
  id: string;
  demo: boolean;
  createdAt: number;
  active: boolean;
  leg1: LegDto;
  leg2: LegDto;
  email: string | null;
  subscriptionArn: string | null;
  modifiers: { luggage: boolean; elders: boolean };
  sim: SimStateDto;
  /** Real time of the last evaluation (throttles evaluate-on-read). */
  lastEvalAt: number | null;
}

export interface AlertRecord {
  state: AlertState;
  version: number;
}

export interface TripBundle {
  trip: TripRecord;
  reports: DelayReportDto[];
  evaluations: EvaluationDto[];
  alert: AlertRecord | null;
}

export async function putTrip(trip: TripRecord): Promise<void> {
  await ddb.send(
    new PutCommand({
      TableName: table(),
      Item: {
        PK: `TRIP#${trip.id}`,
        SK: 'META',
        ...trip,
        ...(trip.active ? { GSI1PK: 'ACTIVE', GSI1SK: trip.id } : {}),
        ttl: nowSec() + 3 * DAY,
      },
    }),
  );
}

export async function getTripBundle(id: string): Promise<TripBundle | null> {
  const items: Record<string, unknown>[] = [];
  let ExclusiveStartKey: QueryCommandInput['ExclusiveStartKey'];
  do {
    const res = await ddb.send(
      new QueryCommand({
        TableName: table(),
        KeyConditionExpression: 'PK = :pk',
        ExpressionAttributeValues: { ':pk': `TRIP#${id}` },
        ExclusiveStartKey,
      }),
    );
    items.push(...((res.Items ?? []) as Record<string, unknown>[]));
    ExclusiveStartKey = res.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  const meta = items.find((i) => i.SK === 'META');
  if (!meta) return null;
  const strip = <T>(i: Record<string, unknown>): T => {
    const { PK: _p, SK: _s, GSI1PK: _g1, GSI1SK: _g2, ttl: _t, ...rest } = i;
    return rest as T;
  };
  const reports = items
    .filter((i) => String(i.SK).startsWith('STATUS#'))
    .map((i) => ({ at: i.at as number, delayMin: i.delayMin as number }));
  const evaluations = items
    .filter((i) => String(i.SK).startsWith('EVAL#'))
    .map((i) => strip<EvaluationDto>(i));
  const alertItem = items.find((i) => i.SK === 'ALERTSTATE');
  return {
    trip: strip<TripRecord>(meta),
    reports,
    evaluations,
    alert: alertItem
      ? { state: alertItem.state as AlertState, version: alertItem.version as number }
      : null,
  };
}

export async function putReports(id: string, reports: DelayReportDto[]): Promise<void> {
  for (const r of reports) {
    await ddb.send(
      new PutCommand({
        TableName: table(),
        Item: {
          PK: `TRIP#${id}`,
          SK: `STATUS#${pad(r.at)}`,
          leg: 1,
          ...r,
          ttl: nowSec() + 7 * DAY,
        },
      }),
    );
  }
}

export async function putEvaluation(id: string, e: EvaluationDto): Promise<void> {
  await ddb.send(
    new PutCommand({
      TableName: table(),
      Item: {
        PK: `TRIP#${id}`,
        SK: `EVAL#${pad(e.at)}#${randomUUID().slice(0, 8)}`,
        ...e,
        ttl: nowSec() + 7 * DAY,
      },
    }),
  );
}

/** Optimistic-locked write: returns false when another evaluation won the race. */
export async function putAlertState(
  id: string,
  state: AlertState,
  prevVersion: number | null,
): Promise<boolean> {
  try {
    await ddb.send(
      new PutCommand({
        TableName: table(),
        Item: {
          PK: `TRIP#${id}`,
          SK: 'ALERTSTATE',
          state,
          version: (prevVersion ?? 0) + 1,
          ttl: nowSec() + 7 * DAY,
        },
        ConditionExpression: prevVersion == null ? 'attribute_not_exists(PK)' : 'version = :v',
        ExpressionAttributeValues: prevVersion == null ? undefined : { ':v': prevVersion },
      }),
    );
    return true;
  } catch (err) {
    if ((err as { name?: string }).name === 'ConditionalCheckFailedException') return false;
    throw err;
  }
}

/** Delete every item of a trip except META (used by simulation reset). */
export async function deleteTripHistory(id: string, keepMeta = true): Promise<void> {
  const bundle = await ddb.send(
    new QueryCommand({
      TableName: table(),
      KeyConditionExpression: 'PK = :pk',
      ExpressionAttributeValues: { ':pk': `TRIP#${id}` },
      ProjectionExpression: 'PK, SK',
    }),
  );
  const keys = (bundle.Items ?? []).filter((i) => !keepMeta || i.SK !== 'META');
  for (let i = 0; i < keys.length; i += 25) {
    await ddb.send(
      new BatchWriteCommand({
        RequestItems: {
          [table()]: keys
            .slice(i, i + 25)
            .map((k) => ({ DeleteRequest: { Key: { PK: k.PK, SK: k.SK } } })),
        },
      }),
    );
  }
}

export async function deleteTrip(id: string): Promise<void> {
  await deleteTripHistory(id, false);
  await ddb.send(new DeleteCommand({ TableName: table(), Key: { PK: `TRIP#${id}`, SK: 'META' } }));
}

export async function listActiveTripIds(): Promise<string[]> {
  const ids: string[] = [];
  let ExclusiveStartKey: QueryCommandInput['ExclusiveStartKey'];
  do {
    const res = await ddb.send(
      new QueryCommand({
        TableName: table(),
        IndexName: 'GSI1',
        KeyConditionExpression: 'GSI1PK = :a',
        ExpressionAttributeValues: { ':a': 'ACTIVE' },
        ExclusiveStartKey,
      }),
    );
    ids.push(...(res.Items ?? []).map((i) => i.GSI1SK as string));
    ExclusiveStartKey = res.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return ids;
}

export interface FogRecord {
  station: string;
  visibilityM: number | null;
  fetchedAt: number;
}

export async function getFog(station: string): Promise<FogRecord | null> {
  const res = await ddb.send(
    new GetCommand({ TableName: table(), Key: { PK: `FOG#${station}`, SK: 'LATEST' } }),
  );
  if (!res.Item) return null;
  return {
    station,
    visibilityM: (res.Item.visibilityM as number | null) ?? null,
    fetchedAt: res.Item.fetchedAt as number,
  };
}

export async function putFog(f: FogRecord): Promise<void> {
  await ddb.send(
    new PutCommand({
      TableName: table(),
      Item: { PK: `FOG#${f.station}`, SK: 'LATEST', ...f, ttl: nowSec() + 2 * 3600 },
    }),
  );
}
