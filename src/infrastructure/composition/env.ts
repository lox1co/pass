import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(50).default(5),
  DATABASE_CA_CERT_BASE64: z.string().optional(),
  APP_URL: z.url().default("http://localhost:3000"),
});

export interface AppConfig {
  readonly appUrl: string;
  readonly database: {
    readonly url: string;
    readonly maxConnections: number;
    readonly caCertificateBase64: string | null;
  };
}

export const readConfig = (source: Record<string, string | undefined> = process.env): AppConfig => {
  const env = schema.parse(source);
  return {
    appUrl: env.APP_URL.replace(/\/$/, ""),
    database: {
      url: env.DATABASE_URL,
      maxConnections: env.DATABASE_POOL_MAX,
      caCertificateBase64: env.DATABASE_CA_CERT_BASE64 || null,
    },
  };
};
