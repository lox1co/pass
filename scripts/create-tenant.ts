import { randomBytes } from "node:crypto";
import { parseArgs } from "node:util";
import { createContainer } from "@/infrastructure/composition/container";
import { readConfig } from "@/infrastructure/composition/env";
import { connect } from "@/infrastructure/db/client";

const USAGE = `Uso: npm run tenant:create -- --slug mi-cafe --name "Mi Café" --owner-name "Ana" --owner-email ana@ejemplo.com
Opcionales: --country PE --time-zone America/Lima --color "#1f5c47" --required-stamps 10 --reward "Café"
La contraseña se toma de OWNER_PASSWORD; si falta, se genera una y se muestra una sola vez.`;

const { values } = parseArgs({
  options: {
    slug: { type: "string" },
    name: { type: "string" },
    "owner-name": { type: "string" },
    "owner-email": { type: "string" },
    country: { type: "string", default: "PE" },
    "time-zone": { type: "string", default: "America/Lima" },
    color: { type: "string", default: "#1f5c47" },
    "required-stamps": { type: "string", default: "10" },
    reward: { type: "string", default: "Café" },
  },
});

const { slug, name, "owner-name": ownerName, "owner-email": ownerEmail } = values;
if (!slug || !name || !ownerName || !ownerEmail) {
  console.error(USAGE);
  process.exit(1);
}

const config = readConfig();
const { db, pool } = connect(config.database);
const provided = process.env["OWNER_PASSWORD"];
const password = provided || randomBytes(12).toString("base64url");
try {
  const result = await createContainer(db).createTenant.execute({
    slug,
    owner: { name: ownerName, email: ownerEmail, password },
    settings: {
      name,
      primaryColor: values.color,
      logoUrl: null,
      countryCode: values.country,
      timeZone: values["time-zone"],
      privacyContact: ownerEmail,
      requiredStamps: Number(values["required-stamps"]),
      rewardType: "free_item",
      rewardValue: values.reward,
      stampCooldownMinutes: 5,
      referralBonusStamps: 2,
      monthlyReferralStampCap: 6,
      regularMinVisits: 2,
      regularWindowDays: 30,
      customerSessionDays: 180,
      staffSessionHours: 12,
      recoveryLinkMinutes: 10,
    },
  });
  if (result.ok) {
    console.log(`Negocio creado: ${config.appUrl}/t/${slug}\nPanel: ${config.appUrl}/t/${slug}/login`);
    if (!provided) console.log(`Contraseña inicial de ${ownerEmail}: ${password}`);
  } else {
    console.error(`No se pudo crear: ${result.error.message}`);
    process.exitCode = 1;
  }
} finally {
  await pool.end();
}
