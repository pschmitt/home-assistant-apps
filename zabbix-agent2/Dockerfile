ARG BUILD_ARCH
ARG BUILD_VERSION
ARG BUILD_BASE_IMAGE=zabbix/zabbix-agent2:alpine-8.0.0@sha256:e345c79a87641601704a1683df3d4b463dd2686aee2c72e8efe18e5b130ceb00

FROM ${BUILD_BASE_IMAGE} AS builder

FROM alpine:edge@sha256:2dea97a48e36f00d50cb2bb9dda99384da355affd1e2041e85dcf20321d9cc83

LABEL org.opencontainers.image.authors="Philipp Schmitt <philipp@schmitt.co>, Lukas Magauer <lukas@magauer.eu>" \
      org.opencontainers.image.url="https://github.com/pschmitt/home-assistant-apps/tree/main/zabbix-agent2" \
      org.opencontainers.image.title="Zabbix Agent 2 image for Home Assistant Add-on" \
      org.opencontainers.image.base.name="alpine"

ENV LANG=C.UTF-8

# Zabbix package from Alpine edge ("~" matches any -rN revision)
# renovate: datasource=repology depName=alpine_edge/zabbix versioning=loose
ARG ZABBIX_VERSION=8.0.0

# Install requirements for add-on
RUN apk add --no-cache jq "zabbix-agent2=~${ZABBIX_VERSION}" zabbix-agent2-plugin-alpine && \
    addgroup -g 102 docker && \
    addgroup zabbix docker && \
    mkdir -p /etc/zabbix/zabbix_agent2.d/plugins.d

# Copy zabbix-agent2 plugins
COPY --from=builder ["/usr/sbin/zabbix-agent2-plugin", "/usr/sbin/zabbix-agent2-plugin"]
# Enable the plugins and loading config files from /etc/zabbix/zabbix_agent2.d
RUN printf '\nPlugins.PostgreSQL.System.Path=/usr/sbin/zabbix-agent2-plugin/mongodb\nPlugins.PostgreSQL.System.Path=/usr/sbin/zabbix-agent2-plugin/postgresql\nInclude=/etc/zabbix/zabbix_agent2.d/*.conf\n' >> /etc/zabbix/zabbix_agent2.conf

# Copy data for add-on
COPY run.sh /
RUN chmod a+x /run.sh

CMD [ "/run.sh" ]
