#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"

HOST="${1:-}"
DB_NAME="${DB_NAME:-pass}"
if [[ ! "$HOST" =~ ^[A-Za-z0-9.-]+$ ]]; then
  echo "Uso: ./setup.sh <dominio-o-IP-publica>" >&2
  exit 1
fi
if [[ -e .env || -e certs ]]; then
  echo "Ya existe una instalación (.env o certs). No se cambia nada." >&2
  exit 1
fi

umask 077
mkdir certs
OWNER_PASSWORD="$(openssl rand -hex 32)"
APP_PASSWORD="$(openssl rand -hex 32)"

cat > .env <<ENV
DB_NAME=$DB_NAME
OWNER_PASSWORD=$OWNER_PASSWORD
APP_PASSWORD=$APP_PASSWORD
ADMIN_PORT=${ADMIN_PORT:-5432}
PUBLIC_PORT=${PUBLIC_PORT:-6432}
ENV

if [[ "$HOST" =~ ^[0-9.]+$ ]]; then SAN="IP:$HOST"; else SAN="DNS:$HOST"; fi
openssl req -x509 -newkey rsa:3072 -nodes -days 3650 -subj "/CN=pass-db CA" \
  -keyout certs/ca.key -out certs/ca.crt 2>/dev/null
openssl req -newkey rsa:3072 -nodes -subj "/CN=$HOST" \
  -keyout certs/server.key -out certs/server.csr 2>/dev/null
openssl x509 -req -in certs/server.csr -CA certs/ca.crt -CAkey certs/ca.key -CAcreateserial -days 3650 \
  -extfile <(printf 'subjectAltName=%s\nextendedKeyUsage=serverAuth\n' "$SAN") -out certs/server.crt 2>/dev/null
rm certs/server.csr

printf '"pass_app" "%s"\n' "$APP_PASSWORD" > certs/userlist.txt
cat > certs/pgbouncer.ini <<INI
[databases]
$DB_NAME = host=postgres port=5432 dbname=$DB_NAME

[pgbouncer]
listen_addr = 0.0.0.0
listen_port = 6432
auth_type = scram-sha-256
auth_file = /etc/pgbouncer/userlist.txt
pool_mode = transaction
default_pool_size = 20
max_client_conn = 300
client_tls_sslmode = require
client_tls_key_file = /etc/pgbouncer/server.key
client_tls_cert_file = /etc/pgbouncer/server.crt
client_tls_protocols = secure
client_login_timeout = 15
ignore_startup_parameters = extra_float_digits
INI

PGBOUNCER_UID="$(docker run --rm --entrypoint id edoburu/pgbouncer:v1.24.1-p1 -u postgres)"
sudo chown "$PGBOUNCER_UID" certs/server.key certs/server.crt certs/userlist.txt certs/pgbouncer.ini
sudo chmod 755 initdb initdb/01-app-role.sh

echo "Variables para Vercel (guárdalas como secretas):"
echo "DATABASE_URL=postgres://pass_app:$APP_PASSWORD@$HOST:${PUBLIC_PORT:-6432}/$DB_NAME"
echo "DATABASE_CA_CERT_BASE64=$(base64 < certs/ca.crt | tr -d '\n')"
