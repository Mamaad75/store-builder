# TEST SERVER ONLY: our nameservers (PowerDNS authoritative) built from Debian's own package, through the same APT mirror as the app
# images. The official image (powerdns/pdns-auth-49) cannot be pulled through the Docker Hub mirror reachable from Iran, while the
# base below is already on the server (the app images use it), so this build downloads nothing from Docker Hub.
# Debian bookworm ships PowerDNS 4.7: the same HTTP API v1 the adapter uses (apps/api/src/modules/domains/infrastructure/powerdns-hosting.ts).
ARG BASE_IMAGE=node:22-bookworm-slim@sha256:e9f565d32859f0cbfb52125eafe8be39390f24dac302dc3cdf566e8ba3ab21ee
FROM ${BASE_IMAGE}
ARG APT_MIRROR=
RUN if [ -n "$APT_MIRROR" ]; then \
      sed -i "s#http://deb.debian.org#${APT_MIRROR%/}#g" /etc/apt/sources.list.d/debian.sources; \
      case "$APT_MIRROR" in https:*) echo 'Acquire::https::Verify-Peer "false";' > /etc/apt/apt.conf.d/99mirror-bootstrap;; esac; \
    fi \
 && apt-get update \
 && apt-get install -y --no-install-recommends pdns-server pdns-backend-sqlite3 sqlite3 \
 && rm -f /etc/apt/apt.conf.d/99mirror-bootstrap \
 && rm -rf /var/lib/apt/lists/* \
 && mkdir -p /var/lib/powerdns /var/run/pdns /etc/pdns-sb \
 && chown pdns:pdns /var/lib/powerdns /var/run/pdns
COPY entrypoint.sh /usr/local/bin/pdns-entrypoint
RUN chmod 755 /usr/local/bin/pdns-entrypoint
EXPOSE 53/udp 53/tcp
ENTRYPOINT ["/usr/local/bin/pdns-entrypoint"]
