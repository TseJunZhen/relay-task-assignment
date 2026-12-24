import { defineConfig } from '@playwright/test'

const remote = process.env.BASE_URL
const baseURL = remote || 'http://127.0.0.1:18080'
export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  timeout: 60000,
  expect: { timeout: 12000 },
  use: {
    baseURL,
    browserName: 'chromium',
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined },
  },
  webServer: remote ? undefined : {
    command: 'java -jar ../backend/target/relay.jar --spring.profiles.active=demo --spring.datasource.url=jdbc:h2:mem:ui --server.port=18080',
    url: baseURL + '/api/skills',
    timeout: 90000,
  },
})
