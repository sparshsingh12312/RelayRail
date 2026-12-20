import { App } from 'aws-cdk-lib';
import { FogModeStack } from '../lib/fogmode-stack';

const app = new App();
// The AWS project is locked to ap-southeast-2 (see DECISIONS.md). No account id is committed:
// CDK resolves it from the `fogmode` profile at deploy time.
new FogModeStack(app, 'FogMode', {
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: 'ap-southeast-2' },
  description: 'RelayTrain: connection-risk alerts for two-train journeys in fog season',
});
