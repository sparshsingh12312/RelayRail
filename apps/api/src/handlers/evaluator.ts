import { listActiveTripIds } from '../db';
import { defaultDeps, evaluateTrip } from '../service';

/** Runs every 2 minutes (EventBridge Scheduler): evaluate every active trip. */
export const handler = async (): Promise<{ evaluated: number; failed: number }> => {
  const ids = await listActiveTripIds();
  const deps = defaultDeps();
  let failed = 0;
  // Small batches keep DynamoDB and SNS calls well inside limits.
  for (let i = 0; i < ids.length; i += 10) {
    const results = await Promise.allSettled(
      ids.slice(i, i + 10).map((id) => evaluateTrip(id, deps, { force: true })),
    );
    for (const r of results) {
      if (r.status === 'rejected') {
        failed++;
        console.error(
          JSON.stringify({ msg: 'evaluate failed', error: (r.reason as Error)?.message }),
        );
      }
    }
  }
  console.log(JSON.stringify({ msg: 'evaluator run', active: ids.length, failed }));
  return { evaluated: ids.length - failed, failed };
};
