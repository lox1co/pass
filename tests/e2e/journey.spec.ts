import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, expect, test } from "@playwright/test";
import { findByPhone, login, openShop, readQr, register, writeCameraVideo } from "./support";

test("invitación, sello, bono, canje y recuperación en otro navegador", async ({ browser, baseURL }) => {
  const slug = await openShop({ requiredStamps: 2, stampCooldownMinutes: 5 });
  const newPage = async () => (await browser.newContext()).newPage();
  const [ana, luis, desk] = [await newPage(), await newPage(), await newPage()];

  await register(ana, `/t/${slug}`, "Ana Torres", "987 654 321");
  const code = await ana.locator(".invite-code").innerText();
  await register(luis, `/t/${slug}?ref=${code}`, "Luis Rojas", "987654322");

  await login(desk, slug);
  await findByPhone(desk, slug, "987654322");
  await expect(desk.getByText("Viene recomendado")).toBeVisible();
  await desk.getByRole("button", { name: "Marcar sello" }).click();
  await expect(desk.getByRole("status")).toContainText("Quien lo invitó recibió 2 sellos");
  await desk.getByRole("button", { name: "Marcar sello" }).click();
  await expect(desk.getByRole("alert").filter({ hasText: "Espera 5 min" })).toBeVisible();

  await expect(ana.getByText("Premio listo. Pídelo en caja")).toBeVisible({ timeout: 15_000 });
  await expect(ana.getByText("2 de 6")).toBeVisible();

  await findByPhone(desk, slug, "987654321");
  desk.once("dialog", (dialog) => void dialog.accept());
  await desk.getByRole("button", { name: "Canjear: Café gratis" }).click();
  await expect(desk.getByRole("status")).toContainText("Premio entregado: Café gratis. Le quedan 0");

  await desk.getByRole("button", { name: "Abrir su tarjeta en otro móvil" }).click();
  const link = await readQr(desk.getByRole("img", { name: /otro dispositivo/ }));
  expect(link.startsWith(`${baseURL}/t/${slug}/recover/`)).toBe(true);

  const newPhone = await newPage();
  await newPhone.goto(link);
  await newPhone.getByRole("button", { name: "Abrir mi tarjeta" }).click();
  await newPhone.waitForURL("**/card");
  await expect(newPhone.getByRole("heading", { name: "Ana Torres" })).toBeVisible();
  await ana.goto(`/t/${slug}/card`);
  await expect(ana.getByRole("heading", { name: "Crea tu tarjeta" })).toBeVisible();

  const thief = await newPage();
  await thief.goto(link);
  await thief.getByRole("button", { name: "Abrir mi tarjeta" }).click();
  await expect(thief.getByText("El enlace caducó o ya se usó")).toBeVisible();
});

test("lee con la cámara el QR que muestra la tarjeta", async ({ page, baseURL }) => {
  const slug = await openShop();
  await register(page, `/t/${slug}`, "Carla Ríos", "987654323");
  const directory = await mkdtemp(join(tmpdir(), "pass-camera-"));
  const video = join(directory, "camera.y4m");
  await writeCameraVideo(await readQr(page.getByRole("img", { name: "Código QR de tu tarjeta" })), video);

  const withCamera = await chromium.launch({
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-video-capture=${video}`,
    ],
  });
  try {
    const desk = await withCamera.newPage(baseURL ? { baseURL } : {});
    await login(desk, slug);
    await desk.getByRole("link", { name: "Caja" }).click();
    await desk.getByRole("button", { name: "Escanear QR" }).click();
    await expect(desk.getByRole("heading", { name: "Carla Ríos" })).toBeVisible({ timeout: 15_000 });
  } finally {
    await withCamera.close();
    await rm(directory, { recursive: true });
  }
});

test("el dueño anula un sello, cambia las reglas y gestiona cajeros", async ({ page, browser }) => {
  const slug = await openShop();
  const customer = await (await browser.newContext()).newPage();
  await register(customer, `/t/${slug}`, "Diego Salas", "987654324");
  await login(page, slug);
  await findByPhone(page, slug, "987654324");
  await page.getByRole("button", { name: "Marcar sello" }).click();
  await expect(page.getByRole("status")).toContainText("Ahora tiene 1");

  await page.getByRole("link", { name: "Panel" }).click();
  await page.getByRole("button", { name: "Anular sello de Diego Salas" }).click();
  await page.getByLabel("Motivo de la anulación").fill("Cliente equivocado");
  await page.getByRole("button", { name: "Anular sello", exact: true }).click();
  await expect(page.getByText("Sello anulado.", { exact: true })).toBeVisible();

  await page.getByRole("tab", { name: "Equipo" }).click();
  await page.getByLabel("Nombre").first().fill("Rosa Quispe");
  await page.getByRole("tabpanel", { name: "Equipo" }).getByLabel("Email").fill("rosa@e2e.example");
  await page.getByRole("tabpanel", { name: "Equipo" }).getByLabel("Contraseña").fill("clave-de-rosa-1");
  await page.getByRole("button", { name: "Añadir cajero" }).click();
  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "Desactivar a Rosa Quispe" }).click();
  await expect(page.getByText("Desactivado")).toBeVisible();

  await page.getByRole("tab", { name: "Ajustes" }).click();
  await page.getByLabel("Tipo de premio").selectOption("percentage_discount");
  await page.getByLabel(/Porcentaje de descuento/).fill("150");
  await page.getByRole("button", { name: "Guardar ajustes" }).click();
  await expect(page.getByText("El descuento debe ser un entero entre 1 y 100.")).toBeVisible();
  await page.getByLabel(/Porcentaje de descuento/).fill("25");
  await page.getByRole("button", { name: "Guardar ajustes" }).click();
  await expect(page.getByText("Ajustes guardados.")).toBeVisible();
  await customer.reload();
  await expect(customer.getByText("25% de descuento")).toBeVisible();
});
