import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import type { Locator, Page } from "@playwright/test";
import jsQR from "jsqr";
import QRCode from "qrcode";
import type { TenantSettingsProps } from "@/domain/tenant/TenantSettings";
import { createContainer } from "@/infrastructure/composition/container";
import { connect } from "@/infrastructure/db/client";
import { settingsProps } from "../support/builders";
import { unwrap } from "../support/unwrap";

export const PASSWORD = "clave-e2e-segura";
export const OWNER_EMAIL = "duena@e2e.example";

export const openShop = async (overrides: Partial<TenantSettingsProps> = {}): Promise<string> => {
  const url = process.env["E2E_DATABASE_URL"] ?? "";
  const { db, pool } = connect({ url, maxConnections: 1, caCertificateBase64: null });
  const slug = `e2e-${randomUUID().slice(0, 12)}`;
  const owner = { name: "Elena", email: OWNER_EMAIL, password: PASSWORD };
  try {
    unwrap(await createContainer(db).createTenant.execute({ slug, settings: settingsProps(overrides), owner }));
  } finally {
    await pool.end();
  }
  return slug;
};

export const register = async (page: Page, path: string, name: string, phone: string): Promise<void> => {
  await page.goto(path);
  await page.getByLabel("Nombre").fill(name);
  await page.getByLabel("Teléfono").fill(phone);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Crear mi tarjeta" }).click();
  await page.waitForURL("**/card");
};

export const login = async (page: Page, slug: string): Promise<void> => {
  await page.goto(`/t/${slug}/login`);
  await page.getByLabel("Email").fill(OWNER_EMAIL);
  await page.getByLabel("Contraseña").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL("**/admin");
};

export const findByPhone = async (page: Page, slug: string, phone: string): Promise<void> => {
  await page.goto(`/t/${slug}/staff`);
  await page.getByLabel("Teléfono del cliente").fill(phone);
  await page.getByRole("button", { name: "Buscar", exact: true }).first().click();
};

export const readQr = async (qr: Locator): Promise<string> => {
  const { pixels, size } = await qr.locator("svg").evaluate(async (svg) => {
    const side = 400;
    const image = new Image();
    const source = new XMLSerializer().serializeToString(svg);
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = side;
    const context = canvas.getContext("2d");
    context?.drawImage(image, 0, 0, side, side);
    return { pixels: Array.from(context?.getImageData(0, 0, side, side).data ?? []), size: side };
  });
  const decoded = jsQR(Uint8ClampedArray.from(pixels), size, size);
  if (!decoded) throw new Error("El QR mostrado no se puede leer.");
  return decoded.data;
};

export const writeCameraVideo = async (payload: string, path: string): Promise<void> => {
  const [width, height, scale] = [640, 480, 8];
  const { modules } = QRCode.create(payload, { errorCorrectionLevel: "M" });
  const left = Math.floor((width - modules.size * scale) / 2);
  const top = Math.floor((height - modules.size * scale) / 2);
  const luma = Buffer.alloc(width * height, 220);
  for (let y = 0; y < modules.size * scale; y += 1) {
    for (let x = 0; x < modules.size * scale; x += 1) {
      if (modules.get(Math.floor(y / scale), Math.floor(x / scale))) luma[(top + y) * width + left + x] = 30;
    }
  }
  const frame = Buffer.concat([Buffer.from("FRAME\n"), luma, Buffer.alloc((width * height) / 2, 128)]);
  const header = Buffer.from(`YUV4MPEG2 W${width} H${height} F10:1 Ip A1:1 C420jpeg\n`);
  await writeFile(path, Buffer.concat([header, ...Array.from({ length: 10 }, () => frame)]));
};
