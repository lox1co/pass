import { connect } from "@/infrastructure/db/client";

export const testDatabaseUrl = () => {
  const url = process.env["TEST_DATABASE_URL"] ?? "postgres://pass:pass@localhost:5433/pass_test";
  if (!new URL(url).pathname.endsWith("_test")) {
    throw new Error("TEST_DATABASE_URL debe apuntar a una base cuyo nombre termine en _test.");
  }
  return url;
};

export const openTestDatabase = () =>
  connect({
    url: testDatabaseUrl(),
    maxConnections: 12,
    caCertificateBase64: process.env["TEST_DATABASE_CA_CERT_BASE64"] ?? null,
  });
