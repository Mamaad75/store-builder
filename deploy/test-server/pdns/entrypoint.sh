#!/bin/sh
# Starts PowerDNS with zones in SQLite (created on first start) and the HTTP API for the platform's API service.
# The API key comes from the environment and is written to a root-only config file (never on the command line, never logged).
# Extra arguments (from compose `command:`) are passed to pdns_server and override the settings below.
set -eu
DB="${PDNS_DB:-/var/lib/powerdns/pdns.sqlite3}"
CONF_DIR="${PDNS_CONF_DIR:-/etc/pdns-sb}"
: "${PDNS_AUTH_API_KEY:?PDNS_AUTH_API_KEY is required (DNS_HOSTING_API_KEY in .env.production)}"

if [ ! -s "$DB" ]; then
  schema=/usr/share/doc/pdns-backend-sqlite3/schema.sqlite3.sql
  if [ -f "$schema" ]; then sqlite3 "$DB" < "$schema"; else zcat "$schema.gz" | sqlite3 "$DB"; fi
  echo "pdns-entrypoint: created $DB"
fi
chown pdns:pdns "$DB" "$(dirname "$DB")"

umask 077
cat > "$CONF_DIR/pdns.conf" <<CONF
launch=gsqlite3
gsqlite3-database=$DB
local-address=0.0.0.0
local-port=53
api=yes
api-key=$PDNS_AUTH_API_KEY
webserver=yes
webserver-address=0.0.0.0
webserver-port=8081
webserver-allow-from=127.0.0.1
setuid=pdns
setgid=pdns
guardian=no
daemon=no
disable-syslog=yes
socket-dir=/var/run/pdns
security-poll-suffix=
CONF
exec pdns_server --config-dir="$CONF_DIR" "$@"
