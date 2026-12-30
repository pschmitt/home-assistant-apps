# Changelog

## 0.26.0

- Update dependency browser-daemon to v0.26.0

## 0.25.0

- Live view: the passkey prompt lists only the accounts the site accepts (with rbw 2.63).
- A profile stays taken until its last browser has quit, and a session's cookies are saved when a client times out.
- Security: pages can no longer reach the daemon through the machine's other addresses.
- Many fixes for recordings, proxies, shared browsers and slow or hung browsers.
- See the [full changelog](https://github.com/pschmitt/browser-daemon/blob/main/CHANGELOG.md).

## 0.24.1

- Extension browsers can open tabs in Firefox containers.
- A plain-HTTP public URL (for example on a private VPN) no longer breaks extension origins.
- See the [full changelog](https://github.com/pschmitt/browser-daemon/blob/main/CHANGELOG.md).

## 0.24.0

- Initial Home Assistant app release with full config-driven support for Chromium sessions, mesh peering, SOCKS5 egress, HTTP/SOCKS5 proxy, upstream proxies, and OIDC.
