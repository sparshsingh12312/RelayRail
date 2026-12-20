import { CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib';
import * as amplify from 'aws-cdk-lib/aws-amplify';
import { CfnStage, CorsHttpMethod, HttpApi, HttpMethod } from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as cw from 'aws-cdk-lib/aws-cloudwatch';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction, OutputFormat } from 'aws-cdk-lib/aws-lambda-nodejs';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as scheduler from 'aws-cdk-lib/aws-scheduler';
import * as targets from 'aws-cdk-lib/aws-scheduler-targets';
import * as sns from 'aws-cdk-lib/aws-sns';
import type { Construct } from 'constructs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const handlers = path.join(here, '../../apps/api/src/handlers');
const repoRoot = path.join(here, '../..');

export class FogModeStack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    // ---------- Amplify Hosting (manual zip deploys; created first so CORS knows the origin)
    const web = new amplify.CfnApp(this, 'WebApp', {
      name: 'fog-mode',
      platform: 'WEB',
      description: 'RelayTrain web app (manual deploys via make deploy-web)',
      customRules: [
        // Single-page app: send every non-file path to index.html.
        {
          source:
            '</^[^.]+$|\\.(?!(css|gif|ico|jpg|jpeg|js|png|txt|svg|woff|woff2|ttf|map|json|webp|webmanifest)$)([^.]+$)/>',
          target: '/index.html',
          status: '200',
        },
      ],
    });
    const branch = new amplify.CfnBranch(this, 'WebMain', {
      appId: web.attrAppId,
      branchName: 'main',
      stage: 'PRODUCTION',
      enableAutoBuild: false,
    });
    const webOrigin = `https://main.${web.attrDefaultDomain}`;

    // ---------- DynamoDB: one on-demand table, TTL, GSI1 lists active trips
    const table = new dynamodb.TableV2(this, 'Table', {
      tableName: 'FogMode',
      partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
      billing: dynamodb.Billing.onDemand(),
      timeToLiveAttribute: 'ttl',
      globalSecondaryIndexes: [
        {
          indexName: 'GSI1',
          partitionKey: { name: 'GSI1PK', type: dynamodb.AttributeType.STRING },
          sortKey: { name: 'GSI1SK', type: dynamodb.AttributeType.STRING },
        },
      ],
      removalPolicy: RemovalPolicy.DESTROY,
    });

    // ---------- SNS: one alerts topic; email subscriptions carry a tripId filter policy
    const topic = new sns.Topic(this, 'Alerts', {
      topicName: 'fogmode-alerts',
      displayName: 'RelayTrain',
    });

    // ---------- Lambda: api, evaluator, fogFetcher (Node 22, arm64, esbuild via NodejsFunction)
    const fn = (name: string, file: string, memoryMb: number, timeoutS: number): NodejsFunction => {
      const logGroup = new logs.LogGroup(this, `${name}Logs`, {
        logGroupName: `/aws/lambda/fogmode-${name}`,
        retention: logs.RetentionDays.ONE_MONTH,
        removalPolicy: RemovalPolicy.DESTROY,
      });
      return new NodejsFunction(this, name, {
        functionName: `fogmode-${name}`,
        entry: path.join(handlers, file),
        handler: 'handler',
        runtime: lambda.Runtime.NODEJS_22_X,
        architecture: lambda.Architecture.ARM_64,
        memorySize: memoryMb,
        timeout: Duration.seconds(timeoutS),
        logGroup,
        projectRoot: repoRoot,
        depsLockFilePath: path.join(repoRoot, 'pnpm-lock.yaml'),
        environment: {
          TABLE_NAME: table.tableName,
          TOPIC_ARN: topic.topicArn,
          NODE_OPTIONS: '--enable-source-maps',
        },
        bundling: {
          format: OutputFormat.CJS,
          target: 'node22',
          minify: true,
          sourceMap: true,
          externalModules: ['@aws-sdk/*'],
        },
      });
    };
    const apiFn = fn('api', 'api.ts', 1024, 15);
    const evaluatorFn = fn('evaluator', 'evaluator.ts', 1024, 60);
    const fogFn = fn('fogFetcher', 'fogFetcher.ts', 512, 20); // loads the all-India timetable

    table.grantReadWriteData(apiFn);
    table.grantReadWriteData(evaluatorFn);
    table.grantWriteData(fogFn);
    topic.grantPublish(apiFn);
    topic.grantPublish(evaluatorFn);
    apiFn.addToRolePolicy(
      new iam.PolicyStatement({ actions: ['sns:Subscribe'], resources: [topic.topicArn] }),
    );
    apiFn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['sns:Unsubscribe', 'sns:GetSubscriptionAttributes'],
        resources: [`${topic.topicArn}:*`],
      }),
    );

    // ---------- API Gateway HTTP API: CORS limited to the web origin, throttled
    const api = new HttpApi(this, 'HttpApi', {
      apiName: 'fogmode-api',
      corsPreflight: {
        allowOrigins: [webOrigin, 'http://localhost:5173', 'http://localhost:4173'],
        allowMethods: [
          CorsHttpMethod.GET,
          CorsHttpMethod.POST,
          CorsHttpMethod.DELETE,
          CorsHttpMethod.OPTIONS,
        ],
        allowHeaders: ['content-type'],
        maxAge: Duration.hours(1),
      },
    });
    const integration = new HttpLambdaIntegration('ApiIntegration', apiFn);
    const routes: [HttpMethod, string][] = [
      [HttpMethod.GET, '/stations'],
      [HttpMethod.GET, '/trains'],
      [HttpMethod.POST, '/trips'],
      [HttpMethod.GET, '/trips/{id}'],
      [HttpMethod.DELETE, '/trips/{id}'],
      [HttpMethod.GET, '/trips/{id}/timeline'],
      [HttpMethod.POST, '/trips/{id}/sim'],
      [HttpMethod.POST, '/trips/{id}/evaluate'],
      [HttpMethod.POST, '/trips/{id}/subscribe'],
      [HttpMethod.DELETE, '/trips/{id}/subscribe'],
    ];
    for (const [method, p] of routes) api.addRoutes({ path: p, methods: [method], integration });
    const stage = api.defaultStage?.node.defaultChild as CfnStage;
    stage.defaultRouteSettings = { throttlingBurstLimit: 40, throttlingRateLimit: 20 };

    // ---------- EventBridge Scheduler: evaluator every 2 min, fog fetcher every 30 min
    new scheduler.Schedule(this, 'EvaluatorSchedule', {
      scheduleName: 'fogmode-evaluator-every-2-min',
      description: 'Re-evaluate connection risk for every active trip',
      schedule: scheduler.ScheduleExpression.rate(Duration.minutes(2)),
      target: new targets.LambdaInvoke(evaluatorFn, {}),
    });
    new scheduler.Schedule(this, 'FogSchedule', {
      scheduleName: 'fogmode-fog-fetcher-every-30-min',
      description: 'Fetch Open-Meteo visibility for every station',
      schedule: scheduler.ScheduleExpression.rate(Duration.minutes(30)),
      target: new targets.LambdaInvoke(fogFn, {}),
    });

    // ---------- CloudWatch: dashboard + alarm on Lambda errors
    const fns = { api: apiFn, evaluator: evaluatorFn, fogFetcher: fogFn };
    const errors = new cw.MathExpression({
      expression: Object.keys(fns)
        .map((k) => `e_${k}`)
        .join(' + '),
      usingMetrics: Object.fromEntries(
        Object.entries(fns).map(([k, f]) => [
          `e_${k}`,
          f.metricErrors({ period: Duration.minutes(5), statistic: 'Sum' }),
        ]),
      ),
      label: 'Lambda errors (all functions)',
      period: Duration.minutes(5),
    });
    new cw.Alarm(this, 'LambdaErrorsAlarm', {
      alarmName: 'fogmode-lambda-errors',
      alarmDescription: 'Any RelayTrain Lambda function reported an error',
      metric: errors,
      threshold: 1,
      evaluationPeriods: 1,
      comparisonOperator: cw.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
      treatMissingData: cw.TreatMissingData.NOT_BREACHING,
    });

    const m = (name: string, statistic = 'Sum'): cw.Metric =>
      new cw.Metric({
        namespace: 'FogMode',
        metricName: name,
        statistic,
        period: Duration.minutes(5),
      });
    new cw.Dashboard(this, 'Dashboard', {
      dashboardName: 'FogMode',
      widgets: [
        [
          new cw.TextWidget({
            markdown:
              '# RelayTrain\nConnection-risk engine: evaluations, alerts sent and P(miss) per trip. Region ap-southeast-2.',
            width: 24,
            height: 2,
          }),
        ],
        [
          new cw.GraphWidget({ title: 'Risk evaluations', left: [m('Evaluations')], width: 8 }),
          new cw.GraphWidget({
            title: 'Alerts sent (by kind)',
            left: [
              new cw.MathExpression({
                expression: "SEARCH('{FogMode,Kind} MetricName=\"AlertsSent\"', 'Sum', 300)",
                label: '',
                period: Duration.minutes(5),
              }),
            ],
            width: 8,
          }),
          new cw.GraphWidget({
            title: 'P(miss) per trip',
            left: [
              new cw.MathExpression({
                expression: "SEARCH('{FogMode,TripId} MetricName=\"PMiss\"', 'Maximum', 60)",
                label: '',
                period: Duration.minutes(1),
              }),
            ],
            leftYAxis: { min: 0, max: 1 },
            leftAnnotations: [
              { value: 0.35, label: 'WATCH', color: '#F59E0B' },
              { value: 0.6, label: 'AT RISK', color: '#EF4444' },
            ],
            width: 8,
          }),
        ],
        [
          new cw.GraphWidget({
            title: 'Lambda invocations',
            left: Object.values(fns).map((f) =>
              f.metricInvocations({ period: Duration.minutes(5) }),
            ),
            width: 8,
          }),
          new cw.GraphWidget({ title: 'Lambda errors', left: [errors], width: 8 }),
          new cw.GraphWidget({
            title: 'API requests and latency',
            left: [api.metricCount({ period: Duration.minutes(5) })],
            right: [api.metricLatency({ period: Duration.minutes(5), statistic: 'p90' })],
            width: 8,
          }),
        ],
      ],
    });

    new CfnOutput(this, 'ApiUrl', { value: api.apiEndpoint });
    new CfnOutput(this, 'WebUrl', { value: webOrigin });
    new CfnOutput(this, 'AmplifyAppId', { value: web.attrAppId });
    new CfnOutput(this, 'AmplifyBranch', { value: branch.branchName });
    new CfnOutput(this, 'TableName', { value: table.tableName });
    new CfnOutput(this, 'TopicArn', { value: topic.topicArn });
    new CfnOutput(this, 'FogFetcherName', { value: fogFn.functionName });
  }
}
