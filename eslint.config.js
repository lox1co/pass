import tseslint from "typescript-eslint";

const forbid = (...layers) => ({
  "no-restricted-imports": [
    "error",
    {
      patterns: [
        ...layers.map((layer) => ({
          group: [`@/${layer}/*`, `**/${layer}/**`],
          message: `Esta capa no puede depender de ${layer}.`,
        })),
        {
          group: ["next", "next/*", "react", "drizzle-orm", "drizzle-orm/*", "pg", "zod", "node:*"],
          message: "El núcleo no puede depender de frameworks ni de detalles de infraestructura.",
        },
      ],
    },
  ],
});

export default tseslint.config(
  { ignores: [".next/**", "dist/**", "node_modules/**", "next-env.d.ts", "playwright-report/**", "test-results/**"] },
  ...tseslint.configs.strict,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/no-extraneous-class": "off",
      "max-lines": ["error", 400],
    },
  },
  { files: ["src/domain/**"], rules: forbid("application", "infrastructure", "presentation") },
  { files: ["src/application/**"], rules: forbid("infrastructure", "presentation") },
  {
    files: ["src/infrastructure/**"],
    rules: {
      "no-restricted-imports": ["error", { patterns: ["@/presentation/*"] }],
    },
  },
);
