# Pass: tarjetas de sellos y referidos

Plataforma multi-tenant de tarjetas de sellos digitales. Cada negocio tiene su portal de cliente, su caja y su panel.

## Empezar

Requisitos: Node 22 y Docker.

```bash
docker compose up -d --wait
npm install
cp .env.example .env
npm run db:migrate
npm run db:seed
npm run dev
```

| Página | Dirección |
|---|---|
| Portal del cliente | http://localhost:3000/t/cafe-aurora |
| Acceso del equipo | http://localhost:3000/t/cafe-aurora/login |

Cuentas demo: `duena@aurora.example` (dueña) y `caja@aurora.example` (caja). Contraseña de ambas: `demo-aurora-2026`.

| Cliente demo | Teléfono | Estado |
|---|---|---|
| Ana Torres | 987654321 | A un sello del premio |
| Bruno Díaz | 987654322 | Premio disponible, con 2 sellos de más |
| Carla Ríos | 987654323 | 4 de 6 sellos de bono usados este mes |
| Gino Ramos | 987654326 | Invitado por Carla, sin primera compra |

El seed no duplica datos y se niega a ejecutarse en producción o contra un host remoto.

## Crear un negocio

```bash
npm run tenant:create -- --slug mi-cafe --name "Mi Café" --owner-name "Ana" --owner-email ana@ejemplo.com
```

La contraseña se toma de `OWNER_PASSWORD`. Si falta, se genera una y se muestra una sola vez.

## Pruebas

```bash
npm run typecheck
npm run lint
npm test                    # dominio, fakes y contratos en memoria
npm run test:integration    # Postgres real: vacía la base pass_test
npm run test:e2e            # navegador, con cámara simulada
```

La primera vez, el E2E necesita un navegador: `npx playwright install chromium`.

## Arquitectura

| Capa | Contenido | Puede depender de |
|---|---|---|
| `src/domain` | Entidades, value objects, políticas y errores | Nada |
| `src/application` | Casos de uso y puertos | `domain` |
| `src/infrastructure` | Postgres, criptografía, QR y `composition/container.ts` | `application`, `domain` |
| `src/presentation` | Controladores HTTP e interfaz | Todas |

ESLint impide las dependencias en sentido contrario. `app/` solo conecta rutas de Next.js con `src/presentation`.

**Añadir un tipo de premio:** crea una clase que implemente `RewardPolicy`, regístrala en `RewardPolicyRegistry.standard()` y añade su opción a `REWARDS` en `SettingsForm.tsx`.

**Reglas que conviene conocer**

- El saldo solo cambia junto con un evento del historial, en la misma transacción. Un trigger impide modificar o borrar eventos.
- El bono se otorga con el primer sello del invitado y se recorta a lo que quepa en el tope del mes local del negocio.
- Al anular un sello también se retira el bono que generó, salvo que ya se haya gastado.
- Cambiar una duración afecta a las sesiones y enlaces nuevos.

## Desplegar: Vercel + Oracle

> El plan gratuito de Vercel es para uso personal y no comercial. Con negocios reales necesitas un plan de pago u otro alojamiento para la app.

### 1. Base de datos en Oracle

En una VPS con Docker y OpenSSL, copia `deploy/oracle` y ejecuta:

```bash
./setup.sh db.tudominio.com   # o la IP pública
docker compose up -d --wait
```

`setup.sh` genera contraseñas y certificados, y muestra las dos variables para Vercel. Guárdalas en un lugar seguro. No subas `.env` ni `certs/`.

Abre el puerto TCP **6432** en la Security List o el NSG de Oracle. Postgres (5432) solo escucha en la propia VPS: no lo abras. Vercel no ofrece IP fija en su plan gratuito, así que PgBouncer queda visible en internet, protegido por TLS obligatorio y una contraseña de 256 bits.

### 2. Migraciones, desde tu ordenador

```bash
ssh -L 5434:localhost:5432 usuario@tu-vps
```

En otra terminal, con el valor `OWNER_PASSWORD` del `.env` de la VPS:

```bash
DATABASE_URL="postgres://pass_owner:OWNER_PASSWORD@localhost:5434/pass" npm run db:migrate
```

Repítelo antes de publicar cada versión que incluya migraciones. Usa la misma `DATABASE_URL` con `npm run tenant:create` y añade `APP_URL` para que muestre las direcciones correctas.

### 3. App en Vercel

Importa el repositorio, elige una región cercana a la de Oracle y define:

| Variable | Valor |
|---|---|
| `DATABASE_URL` | La que mostró `setup.sh`, sin añadir `sslmode` |
| `DATABASE_CA_CERT_BASE64` | La que mostró `setup.sh` |
| `DATABASE_POOL_MAX` | `3` |
| `APP_URL` | `https://tu-app.vercel.app`, o tu dominio |

`APP_URL` forma parte de los QR: si cambias de dominio, vuelve a imprimir los carteles.

### 4. Copias de seguridad

Programa `backup.sh` cada día con `crontab -e`:

```
17 8 * * * /ruta/a/deploy/oracle/backup.sh
```

Conserva 14 días. Copia los archivos también fuera de la VPS: Oracle puede recuperar instancias gratuitas inactivas.

```bash
scp usuario@tu-vps:/ruta/a/deploy/oracle/backups/ARCHIVO.dump .
```

Para restaurar en una base nueva:

```bash
docker compose exec -T postgres createdb -U pass_owner restaurada
docker compose exec -T postgres pg_restore -U pass_owner -d restaurada --exit-on-error < backups/ARCHIVO.dump
```

## Antes de usarlo con clientes reales

- El aviso de privacidad es un borrador: debe revisarlo un abogado (en Perú, Ley 29733).
- No hay pantalla para borrar o corregir los datos de un cliente. Esas solicitudes requieren trabajo manual en la base.
- El teléfono no se verifica por SMS al registrarse.
- No hay recuperación de contraseña para el equipo.
