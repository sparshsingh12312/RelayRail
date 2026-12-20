import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    env: { TABLE_NAME: 'FogModeTest', TOPIC_ARN: 'arn:aws:sns:ap-southeast-2:000000000000:alerts' },
    coverage: { provider: 'v8', include: ['src/**/*.ts'], reporter: ['text-summary'] },
  },
});
