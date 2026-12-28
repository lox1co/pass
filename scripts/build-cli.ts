import { cp } from "node:fs/promises";
import { build } from "esbuild";

const OUT = "dist/cli";

await build({
  entryPoints: ["scripts/deploy-database.ts", "scripts/create-tenant.ts"],
  outdir: OUT,
  outExtension: { ".js": ".mjs" },
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  external: ["pg-native"],
  banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
});
await cp("src/infrastructure/db/migrations", `${OUT}/migrations`, { recursive: true });
