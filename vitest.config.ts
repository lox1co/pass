import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const alias = {
  "@tests": fileURLToPath(new URL("./tests", import.meta.url)),
  "@": fileURLToPath(new URL("./src", import.meta.url)),
};

export default defineConfig({
  resolve: { alias },
  test: {
    projects: [
      {
        resolve: { alias },
        test: { name: "unit", include: ["tests/unit/**/*.test.ts", "tests/contract/memory.test.ts"] },
      },
      {
        resolve: { alias },
        test: {
          name: "integration",
          include: ["tests/integration/**/*.test.ts", "tests/contract/postgres.test.ts"],
          globalSetup: "tests/integration/globalSetup.ts",
          testTimeout: 20_000,
        },
      },
    ],
  },
});
