import { defineConfig } from '@playwright/test';

// NOT YET EXECUTED in the authoring environment (no browser available there).
// Fake media flags let headless Chromium "grant" camera/mic with a synthetic feed.
export default defineConfig({
  testDir: './e2e',
  timeout: 60000,
  use: {
    baseURL: 'http://localhost:5173',
    launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] },
    permissions: ['camera', 'microphone'],
  },
  webServer: [
    { command: 'npm --prefix ../server start', url: 'http://localhost:4000/health', reuseExistingServer: true },
    { command: 'npm run dev', url: 'http://localhost:5173', reuseExistingServer: true },
  ],
});
