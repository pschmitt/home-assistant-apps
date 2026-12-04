FROM alpine:edge@sha256:2dea97a48e36f00d50cb2bb9dda99384da355affd1e2041e85dcf20321d9cc83

ARG BUILD_ARCH
ARG BUILD_VERSION

LABEL org.opencontainers.image.authors="Philipp Schmitt <philipp@schmitt.co>, Lukas Magauer <lukas@magauer.eu>" \
      org.opencontainers.image.url="https://github.com/pschmitt/home-assistant-apps/tree/main/zabbix-agent" \
      org.opencontainers.image.title="Zabbix Agent image for Home Assistant Add-on" \
      org.opencontainers.image.base.name="alpine"

ENV LANG=C.UTF-8

# Zabbix package from Alpine edge ("~" matches any -rN revision)
# renovate: datasource=repology depName=alpine_edge/zabbix versioning=loose
ARG ZABBIX_VERSION=8.0.0

# Install requirements for add-on
RUN apk add --no-cache jq "zabbix-agent=~${ZABBIX_VERSION}"

# Copy data for add-on
COPY run.sh /
RUN chmod a+x /run.sh

CMD [ "/run.sh" ]
