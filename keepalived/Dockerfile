FROM osixia/keepalived:2.4.3@sha256:4bf02d569ed240e6da272242b368ce5a25cf0f7d92114536367ee2c963c318a2

ARG BUILD_ARCH
ARG BUILD_VERSION

LABEL maintainer="Philipp Schmitt <philipp@schmitt.co>"

ENV LANG=C.UTF-8

# Install requirements for add-on
RUN apk add --no-cache jq

# Copy data for add-on
COPY run.sh /
RUN chmod a+x /run.sh

ENTRYPOINT [ "/run.sh" ]
