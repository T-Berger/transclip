import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  forbidOnly: Boolean(process.env.CI),
  // Every test starts its own browser, so a few can run side by side.
  fullyParallel: true,
  workers: 4,
  timeout: 60000,
  expect: { timeout: 5000 },
  // Without this, a stuck click waits for the whole test and the report does not name it.
  use: { actionTimeout: 5000 },
})
