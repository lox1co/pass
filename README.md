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

## Desplegar en una VPS con Dokploy

`docker-compose.dokploy.yml` levanta tres servicios:

| Servicio | Función |
|---|---|
| `pass-db` | Postgres, con sus datos en el volumen `pass-db-data`. No publica ningún puerto |
| `migrate` | Aplica las migraciones y prepara el usuario de la app en cada despliegue, y termina |
| `app` | Next.js en el puerto interno 3000. Arranca solo si `migrate` terminó bien |

### 1. Crear el servicio

En Dokploy, crea un servicio **Compose** de tipo Docker Compose, conecta este repositorio y su rama, y pon como ruta del archivo `./docker-compose.dokploy.yml`.

### 2. Variables

Genera dos contraseñas distintas ejecutando dos veces `openssl rand -hex 32`. Usa ese formato: van dentro de una URL y otros símbolos la romperían. En la pestaña **Environment**:

```
DB_OWNER_PASSWORD=primera-contraseña
DB_APP_PASSWORD=segunda-contraseña
APP_URL=https://sellos.tudominio.com
```

- `APP_URL` debe coincidir con el dominio final, con `https://` y sin barra al final. Forma parte de los QR: si cambia, vuelve a imprimir los carteles.
- `DB_OWNER_PASSWORD` se fija al crear la base. Cambiarla aquí después no la cambia en Postgres y `migrate` fallará.
- `DB_APP_PASSWORD` sí puede cambiarse: se aplica en el siguiente despliegue.

### 3. Dominio

Apunta el DNS del dominio a la VPS. En la pestaña **Domains**, añade el dominio con servicio `app`, puerto `3000` y HTTPS activado. Dokploy configura el proxy al desplegar, así que pulsa **Deploy** después de cualquier cambio de dominio. La cámara de caja necesita HTTPS.

En Oracle Cloud, abre los puertos 80 y 443 en la Security List o el NSG. No abras el de Postgres.

### 4. Crear el primer negocio

Abre la terminal del contenedor `app` en Dokploy y ejecuta:

```bash
node cli/create-tenant.mjs --slug mi-cafe --name "Mi Café" --owner-name "Ana" --owner-email ana@ejemplo.com
```

Muestra las direcciones y la contraseña inicial una sola vez.

### 5. Copias de seguridad

En la VPS, localiza el contenedor con `docker ps --filter name=pass-db` y usa su nombre:

```bash
docker exec CONTENEDOR pg_dump -U pass_owner -Fc pass > pass.dump
```

Para restaurar en una base nueva:

```bash
docker exec CONTENEDOR createdb -U pass_owner restaurada
docker exec -i CONTENEDOR pg_restore -U pass_owner -d restaurada --exit-on-error < pass.dump
```

Programa la copia a diario y guarda los archivos también fuera de la VPS. Borrar el volumen `pass-db-data` borra todos los datos.

### Notas

- El despliegue compila la app en la VPS. Con 1 GB de RAM puede quedarse sin memoria: usa 2 GB o más, o añade swap.
- Si pones un proxy delante, como Cloudflare, el límite de intentos puede agrupar a clientes distintos bajo una misma IP.

## Antes de usarlo con clientes reales

- El aviso de privacidad es un borrador: debe revisarlo un abogado (en Perú, Ley 29733).
- No hay pantalla para borrar o corregir los datos de un cliente. Esas solicitudes requieren trabajo manual en la base.
- El teléfono no se verifica por SMS al registrarse.
- No hay recuperación de contraseña para el equipo.
