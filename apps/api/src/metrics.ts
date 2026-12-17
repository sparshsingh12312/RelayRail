/**
 * CloudWatch Embedded Metric Format: one structured log line becomes metrics, no SDK calls needed.
 * Namespace FogMode: Evaluations, AlertsSent (by Kind), PMiss (by TripId).
 */
export function emitMetrics(
  metrics: Record<string, number>,
  dimensions: Record<string, string> = {},
  extra: Record<string, unknown> = {},
): void {
  const names = Object.keys(metrics);
  console.log(
    JSON.stringify({
      _aws: {
        Timestamp: Date.now(),
        CloudWatchMetrics: [
          {
            Namespace: 'FogMode',
            Dimensions: [Object.keys(dimensions)],
            Metrics: names.map((Name) => ({ Name, Unit: Name === 'PMiss' ? 'None' : 'Count' })),
          },
        ],
      },
      ...dimensions,
      ...metrics,
      ...extra,
    }),
  );
}
