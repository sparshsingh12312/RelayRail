import {
  GetSubscriptionAttributesCommand,
  PublishCommand,
  SNSClient,
  SubscribeCommand,
  UnsubscribeCommand,
} from '@aws-sdk/client-sns';
import {
  BatchWriteCommand,
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
} from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';

type Item = Record<string, unknown>;

/** A tiny in-memory DynamoDB behind aws-sdk-client-mock: enough for our access patterns. */
export function fakeAws() {
  const table = new Map<string, Item>();
  const key = (pk: unknown, sk: unknown): string => `${String(pk)}|${String(sk)}`;
  const ddb = mockClient(DynamoDBDocumentClient);
  const sns = mockClient(SNSClient);
  const published: { subject: string; message: string; tripId: string }[] = [];

  ddb
    .on(PutCommand)
    .callsFake(
      (input: { Item: Item; ConditionExpression?: string; ExpressionAttributeValues?: Item }) => {
        const k = key(input.Item.PK, input.Item.SK);
        const existing = table.get(k);
        if (input.ConditionExpression === 'attribute_not_exists(PK)' && existing) {
          throw Object.assign(new Error('cond'), { name: 'ConditionalCheckFailedException' });
        }
        if (
          input.ConditionExpression === 'version = :v' &&
          existing?.version !== input.ExpressionAttributeValues?.[':v']
        ) {
          throw Object.assign(new Error('cond'), { name: 'ConditionalCheckFailedException' });
        }
        table.set(k, structuredClone(input.Item));
        return {};
      },
    );
  ddb
    .on(GetCommand)
    .callsFake((input: { Key: Item }) => ({
      Item: structuredClone(table.get(key(input.Key.PK, input.Key.SK))),
    }));
  ddb.on(DeleteCommand).callsFake((input: { Key: Item }) => {
    table.delete(key(input.Key.PK, input.Key.SK));
    return {};
  });
  ddb
    .on(BatchWriteCommand)
    .callsFake((input: { RequestItems: Record<string, { DeleteRequest: { Key: Item } }[]> }) => {
      for (const reqs of Object.values(input.RequestItems))
        for (const r of reqs) table.delete(key(r.DeleteRequest.Key.PK, r.DeleteRequest.Key.SK));
      return {};
    });
  ddb
    .on(QueryCommand)
    .callsFake((input: { IndexName?: string; ExpressionAttributeValues: Item }) => {
      const items = [...table.values()];
      if (input.IndexName === 'GSI1') {
        return { Items: items.filter((i) => i.GSI1PK === input.ExpressionAttributeValues[':a']) };
      }
      const pk = input.ExpressionAttributeValues[':pk'];
      return {
        Items: items
          .filter((i) => i.PK === pk)
          .sort((a, b) => String(a.SK).localeCompare(String(b.SK)))
          .map((i) => structuredClone(i)),
      };
    });

  sns
    .on(SubscribeCommand)
    .resolves({ SubscriptionArn: 'arn:aws:sns:ap-southeast-2:000000000000:alerts:sub-1' });
  sns.on(UnsubscribeCommand).resolves({});
  sns
    .on(GetSubscriptionAttributesCommand)
    .resolves({ Attributes: { PendingConfirmation: 'true' } });
  sns
    .on(PublishCommand)
    .callsFake(
      (input: {
        Subject: string;
        Message: string;
        MessageAttributes: Record<string, { StringValue: string }>;
      }) => {
        published.push({
          subject: input.Subject,
          message: input.Message,
          tripId: input.MessageAttributes.tripId!.StringValue,
        });
        return { MessageId: 'm' };
      },
    );

  return {
    table,
    ddb,
    sns,
    published,
    reset: () => {
      table.clear();
      published.length = 0;
    },
  };
}
