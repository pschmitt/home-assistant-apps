FROM python:3.15@sha256:9a432b7f5e2d651c668113227e93fac71728470ccc792061e903c2f074741028

ARG BUILD_ARCH
ARG BUILD_VERSION

LABEL maintainer="Philipp Schmitt <philipp@schmitt.co>"

RUN apt-get update && \
    apt-get install -y --no-install-recommends jq && \
    READTHEDOCS=True pip3 install --no-cache-dir picamera && \
    rm -rf /var/lib/apt/lists/*

COPY web_streaming.py /web_streaming.py
COPY run.sh /run.sh

ENTRYPOINT ["/run.sh"]
