# syntax=docker/dockerfile:1@sha256:572cebbc2b15e6f84c077742952674889cb63cd5e9b80abdffcbe587b6f19183

# Static Caddy binary, used as the TLS terminator in front of the server
FROM docker.io/library/caddy:2-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0 AS caddy

# The official YourOwnWeigh image: plain HTTP on 8080, data in /data
FROM ghcr.io/tomanthony/yourownweigh:0.6.0@sha256:e97065445e652a86f818b2abd8bfacfc900d36a93921d2a70816257dbc8a33ee

ARG BUILD_VERSION=0.1.0
ARG BUILD_ARCH

LABEL \
  io.hass.version="${BUILD_VERSION}" \
  io.hass.type="app" \
  io.hass.arch="${BUILD_ARCH}" \
  org.opencontainers.image.title="YourOwnWeigh Home Assistant app" \
  org.opencontainers.image.source="https://github.com/pschmitt/home-assistant-apps/tree/main/yourownweigh"

COPY --from=caddy /usr/bin/caddy /usr/bin/caddy
COPY run.sh /run.sh
COPY provision.mjs /provision.mjs

# The base image drops to the `node` user. run.sh needs root to fix the
# ownership of /data (Supervisor creates it as root) and to read /ssl, then
# starts Node and Caddy as uid 1000.
# hadolint ignore=DL3002
USER 0

RUN chmod 0755 /run.sh

CMD ["/run.sh"]
