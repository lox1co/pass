import { expect, test } from "@playwright/test";
import { login, openShop, register } from "./support";

const UNKNOWN_ID = "3f0c1a52-6d1c-4b7a-9f51-0a5d4b1c2d3e";

test("la API exige origen propio, sesión, rol y datos válidos", async ({ request, baseURL }) => {
  const slug = await openShop();
  const headers = { origin: baseURL ?? "" };
  const url = `/api/t/${slug}`;
  const stamp = { customerId: UNKNOWN_ID, idempotencyKey: "0123456789abcdef" };

  expect((await request.post(`${url}/staff/stamps`, { data: stamp })).status()).toBe(403);
  const foreign = { origin: "https://malicioso.example" };
  expect((await request.post(`${url}/staff/stamps`, { data: stamp, headers: foreign })).status()).toBe(403);
  expect((await request.post(`${url}/staff/stamps`, { data: stamp, headers })).status()).toBe(401);
  expect((await request.get(`${url}/admin/dashboard`)).status()).toBe(401);
  expect((await request.get(`${url}/card`)).status()).toBe(401);
  expect((await request.post(`${url}/customers`, { data: { name: "x" }, headers })).status()).toBe(400);
  expect((await request.post(`${url}/customers`, { data: "no-json", headers })).status()).toBe(400);
  expect((await request.get("/api/t/no-existe/card")).status()).toBe(404);
  expect((await request.get("/t/no-existe")).status()).toBe(404);
});

test("una sesión no sirve en otro negocio ni para otro rol", async ({ page, baseURL }) => {
  const [aurora, luna] = [await openShop(), await openShop()];
  await login(page, aurora);
  const cookies = await page.context().cookies();
  const session = cookies.find((cookie) => cookie.name === `pass_s_${aurora}`);
  expect(session).toMatchObject({ httpOnly: true, sameSite: "Lax" });
  await page.context().addCookies([
    { name: `pass_s_${luna}`, value: session?.value ?? "", url: baseURL ?? "" },
    { name: `pass_c_${aurora}`, value: session?.value ?? "", url: baseURL ?? "" },
  ]);
  expect((await page.request.get(`/api/t/${luna}/admin/dashboard`)).status()).toBe(401);
  expect((await page.request.get(`/api/t/${aurora}/card`)).status()).toBe(401);
  expect((await page.request.get(`/api/t/${aurora}/admin/dashboard`)).status()).toBe(200);
  await page.goto(`/t/${luna}/staff`);
  await expect(page).toHaveURL(`/t/${luna}/login`);
});

test("un teléfono registrado no revela la tarjeta existente", async ({ page, browser }) => {
  const slug = await openShop();
  await register(page, `/t/${slug}`, "Ana Torres", "987654321");
  const stranger = await (await browser.newContext()).newPage();
  await stranger.goto(`/t/${slug}`);
  await stranger.getByLabel("Nombre").fill("Otra Persona");
  await stranger.getByLabel("Teléfono").fill("+51 987 654 321");
  await stranger.getByRole("checkbox").check();
  await stranger.getByRole("button", { name: "Crear mi tarjeta" }).click();
  await expect(stranger.getByText("Ese teléfono ya tiene tarjeta")).toBeVisible();
  await expect(stranger.getByText("Ana Torres")).toHaveCount(0);
});
