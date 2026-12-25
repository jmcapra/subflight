import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.mjs',
  use: { baseURL: 'http://127.0.0.1:5147' },
  webServer: { command: 'npm run preview -- --host 127.0.0.1 --port 5147 --strictPort', port: 5147 },
})
