#!/usr/bin/env bash

# Entrypoint of the YourOwnWeigh Home Assistant app: Caddy terminates TLS on
# 8443 (and optionally serves the scale-only routes over HTTP on 8082) and
# forwards to the server on 8080 / 8081. Both run as uid 1000.

OPTIONS=/data/options.json
TLS_DIR=/run/yow-tls
CADDY_DIR=/run/yow-caddy
SSL_DIR=/ssl
UID_GID=1000

NODE_PID=
CADDY_PID=
PROVISION_PID=

log() {
  printf '[yourownweigh] %s\n' "$*" >&2
}

opt() {
  node -e '
    const o = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
    const v = o[process.argv[2]];
    process.stdout.write(v == null ? "" : String(v));
  ' "$OPTIONS" "$1"
}

stop_all() {
  local pid

  for pid in "$NODE_PID" "$CADDY_PID" "$PROVISION_PID"
  do
    if [[ -n "$pid" ]]
    then
      kill "$pid" 2>/dev/null
    fi
  done
}

# Copy the first N certificates of a PEM chain (0 = copy everything). Withings
# scales reject a chain of 4096 bytes or more, and a Let's Encrypt chain with
# the cross-signed root is larger than that.
trim_chain() {
  local src="$1"
  local dst="$2"
  local count="$3"

  if [[ "$count" -eq 0 ]]
  then
    cat "$src" > "$dst"
    return
  fi

  awk -v max="$count" '
    /-----BEGIN CERTIFICATE-----/ { n++ }
    n >= 1 && n <= max { print }
  ' "$src" > "$dst"
}

write_caddyfile() {
  local host="$1"
  local cert="$2"
  local key="$3"
  local http_scale="$4"

  {
    printf '{\n  auto_https off\n  admin off\n}\n\n'
    printf 'https://%s:8443 {\n' "$host"
    printf '  tls %s %s\n' "$cert" "$key"
    printf '  reverse_proxy 127.0.0.1:8080\n}\n'

    if [[ -n "$http_scale" ]]
    then
      # Scale-only: the server answers 404 for everything but the scale POSTs
      printf '\nhttp://:8082 {\n  reverse_proxy 127.0.0.1:8081\n}\n'
    fi
  } > "${CADDY_DIR}/Caddyfile"
}

main() {
  local host
  local certfile
  local keyfile
  local http_scale
  local chain_certs

  host="$(opt public_hostname)" || return 1
  certfile="$(opt certfile)" || return 1
  keyfile="$(opt keyfile)" || return 1
  http_scale="$(opt http_scale_listener)" || return 1
  chain_certs="$(opt chain_certs)" || return 1

  if [[ ! "$chain_certs" =~ ^[0-9]+$ ]]
  then
    chain_certs=0
  fi

  # The option is a boolean, so only the string "true" enables the listener
  if [[ "$http_scale" != "true" ]]
  then
    http_scale=
  fi

  if [[ ! "$host" =~ ^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$ ]]
  then
    log "Set 'public_hostname' to the DNS name the scale and your browser use (for example yow.example.org)."
    return 2
  fi

  if [[ ! "$certfile" =~ ^[A-Za-z0-9._-]+$ || ! "$keyfile" =~ ^[A-Za-z0-9._-]+$ ]]
  then
    log "'certfile' and 'keyfile' are file names inside /ssl, without a path."
    return 2
  fi

  if [[ ! -r "${SSL_DIR}/${certfile}" || ! -r "${SSL_DIR}/${keyfile}" ]]
  then
    log "Cannot read ${SSL_DIR}/${certfile} or ${SSL_DIR}/${keyfile}. Put a certificate for ${host} there."
    return 2
  fi

  # Caddy runs unprivileged, so hand it a private copy of the certificate.
  # Restart the app after renewing the certificate.
  install -d -m 0700 -o "$UID_GID" -g "$UID_GID" "$TLS_DIR" "$CADDY_DIR" || return 1
  trim_chain "${SSL_DIR}/${certfile}" "${TLS_DIR}/cert.pem" "$chain_certs" || return 1
  chown "$UID_GID:$UID_GID" "${TLS_DIR}/cert.pem" || return 1
  chmod 0600 "${TLS_DIR}/cert.pem" || return 1
  install -m 0600 -o "$UID_GID" -g "$UID_GID" "${SSL_DIR}/${keyfile}" "${TLS_DIR}/key.pem" || return 1

  write_caddyfile "$host" "${TLS_DIR}/cert.pem" "${TLS_DIR}/key.pem" "$http_scale" || return 1
  chown "$UID_GID:$UID_GID" "${CADDY_DIR}/Caddyfile" || return 1

  # Supervisor creates /data as root; the server runs as the node user
  chown -R "$UID_GID:$UID_GID" /data || return 1

  local -a node_env=("YOW_PUBLIC_ORIGIN=https://${host}")
  if [[ -n "$http_scale" ]]
  then
    node_env+=("YOW_SCALE_PORT=8081" "YOW_SCALE_PROXY_HOST=${host}")
  fi

  # With an admin password configured, use a fresh token per start that only
  # the provisioning script gets, through the environment. Without one the
  # server makes its own token and writes it to /data/bootstrap-token.txt. In
  # both cases the server also prints it to stdout while no admin exists, so
  # that line is filtered out of the app log below.
  if [[ -n "$(opt admin_password)" ]]
  then
    YOW_BOOTSTRAP_TOKEN="$(node -e '
      process.stdout.write(require("crypto").randomBytes(32).toString("hex"));
    ')" || return 1
    export YOW_BOOTSTRAP_TOKEN
  fi

  trap stop_all TERM INT

  log "Starting YourOwnWeigh for https://${host}"
  cd /app || return 1
  setpriv --reuid="$UID_GID" --regid="$UID_GID" --clear-groups \
    env "${node_env[@]}" \
    node --experimental-strip-types server/ts/local.ts \
    > >(grep --line-buffered -v 'First-run bootstrap token') &
  NODE_PID=$!

  # Create the admin account and the configured users. It is not part of the
  # wait below: a failure is logged and leaves the server running.
  setpriv --reuid="$UID_GID" --regid="$UID_GID" --clear-groups \
    node /provision.mjs &
  PROVISION_PID=$!

  setpriv --reuid="$UID_GID" --regid="$UID_GID" --clear-groups \
    env XDG_DATA_HOME="${CADDY_DIR}/data" XDG_CONFIG_HOME="${CADDY_DIR}/config" \
    caddy run --config "${CADDY_DIR}/Caddyfile" --adapter caddyfile &
  CADDY_PID=$!

  # Either one ending takes the whole app down so Supervisor can restart it
  wait -n "$NODE_PID" "$CADDY_PID"
  local rc=$?

  stop_all
  wait
  return "$rc"
}

if [[ "${BASH_SOURCE[0]}" == "${0}" ]]
then
  main "$@"
  exit $?
fi

# vim: set ft=sh et ts=2 sw=2 :
