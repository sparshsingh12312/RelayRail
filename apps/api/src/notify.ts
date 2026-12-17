import {
  GetSubscriptionAttributesCommand,
  PublishCommand,
  SNSClient,
  SubscribeCommand,
  UnsubscribeCommand,
} from '@aws-sdk/client-sns';

export const sns = new SNSClient({});
const topic = (): string => {
  const t = process.env.TOPIC_ARN;
  if (!t) throw new Error('TOPIC_ARN is not set');
  return t;
};

/** Email subscription that only receives this trip's alerts (SNS filter policy on tripId). */
export async function subscribeEmail(tripId: string, email: string): Promise<string | null> {
  const res = await sns.send(
    new SubscribeCommand({
      TopicArn: topic(),
      Protocol: 'email',
      Endpoint: email,
      ReturnSubscriptionArn: true,
      Attributes: { FilterPolicy: JSON.stringify({ tripId: [tripId] }) },
    }),
  );
  return res.SubscriptionArn ?? null;
}

export async function unsubscribe(arn: string | null): Promise<void> {
  if (!arn || !arn.startsWith('arn:')) return;
  try {
    await sns.send(new UnsubscribeCommand({ SubscriptionArn: arn }));
  } catch (err) {
    // Pending subscriptions cannot be removed by the API; they expire after 3 days.
    console.warn(JSON.stringify({ msg: 'unsubscribe failed', name: (err as Error).name }));
  }
}

export async function subscriptionStatus(
  arn: string | null,
): Promise<'none' | 'pending' | 'confirmed'> {
  if (!arn || !arn.startsWith('arn:')) return arn ? 'pending' : 'none';
  try {
    const res = await sns.send(new GetSubscriptionAttributesCommand({ SubscriptionArn: arn }));
    return res.Attributes?.PendingConfirmation === 'false' ? 'confirmed' : 'pending';
  } catch {
    return 'pending';
  }
}

export async function publishAlert(
  tripId: string,
  subject: string,
  message: string,
): Promise<void> {
  await sns.send(
    new PublishCommand({
      TopicArn: topic(),
      Subject: subject.slice(0, 99),
      Message: message,
      MessageAttributes: { tripId: { DataType: 'String', StringValue: tripId } },
    }),
  );
}
