import type { Pool } from "pg";

const ROLE = "pass_app";

export const provisionAppRole = async (pool: Pool, password: string): Promise<void> => {
  const { rows } = await pool.query<{ statement: string }>(
    `SELECT format(
       CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = $1) THEN 'ALTER ROLE %I ' ELSE 'CREATE ROLE %I ' END
         || 'LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD %L',
       $1::text, $2::text) AS statement`,
    [ROLE, password],
  );
  const statement = rows[0]?.statement;
  if (!statement) throw new Error("No se pudo preparar el rol de la aplicación.");
  await pool.query(statement);
  await pool.query(`
    GRANT USAGE ON SCHEMA public TO ${ROLE};
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${ROLE};
    GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${ROLE};
    REVOKE UPDATE, DELETE ON ledger_events FROM ${ROLE};
  `);
};
