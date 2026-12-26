import { defineConfig } from "@playwright/test";

const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;
const databaseUrl = process.env["E2E_DATABASE_URL"] ?? "postgres://pass:pass@localhost:5433/pass_e2e";
process.env["E2E_DATABASE_URL"] = databaseUrl;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  timeout: 45_000,
  use: { baseURL, locale: "es-PE", trace: "retain-on-failure" },
  webServer: {
    command: `npm run db:migrate && npm run build && npx next start -p ${PORT}`,
    url: baseURL,
    timeout: 180_000,
    env: { DATABASE_URL: databaseUrl, APP_URL: baseURL },
  },
});
