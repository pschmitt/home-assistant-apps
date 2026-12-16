# Browser Daemon Home Assistant App

Run a [browser-daemon](https://github.com/pschmitt/browser-daemon) node directly on Home Assistant — either as a full headful Chromium & Firefox node, a lightweight SOCKS5/HTTP proxy exit node in your mesh, or both.

## Common setups

### 1. Standalone browser node

Leave the default options as-is and start the app:

- Open the **Web UI** (port `3001`) to view the dashboard, launch Chromium or Firefox sessions, and take over tabs.
- Connect Playwright / CDP clients to `ws://<home-assistant-host>:3001/chromium` or Firefox WebDriver BiDi clients to `ws://<home-assistant-host>:3001/firefox`.
- Persistent profiles and recordings are stored in `/data/profiles` and `/data/recordings`.

### 2. Residential / LAN SOCKS5 egress node for a mesh

To expose your Home Assistant network to other `browser-daemon` nodes:

1. Set `node_name` (for example `homeassistant`) and `cluster_secret` to match your mesh.
2. Add your other nodes under `peers` and set `public_url` to the URL peers use to reach this node.
3. Under `socks_proxy`:
   - Set `enabled: true`
   - Optionally set `advertise` if peers reach the SOCKS5 port at a different host than `public_url`
   - Optionally restrict `allow` (e.g. `10.0.0.0/8`) or add `username` + `password` for non-mesh SOCKS5 clients.
4. In the app's **Network** section, map port `1080/tcp` to `1080`.
5. Optional: set `browser.max_sessions: 0` if you want this node to act as a proxy-only node without running local browsers.

### 3. HTTP/SOCKS5 proxy for paired browser extensions

1. Set `cluster_secret` (or `http_proxy.password`).
2. Under `http_proxy`, set `enabled: true` (and optionally `advertise` and `allow`).
3. In the app's **Network** section, map port `3128/tcp` to `3128`.

## Security notes

- All secrets (`cluster_secret`, `socks_proxy.password`, `http_proxy.password`, `oidc.client_secret`, and `upstream_proxies`) are written to `0600` files in `/run/browser-daemon/` and passed via `*-file` flags, never exposed on the process command line.
- `browser-daemon` refuses to start an open unauthenticated SOCKS5 or HTTP proxy on `0.0.0.0`.
- Home Assistant hostnames and LAN IPs are automatically added to `--allowed-host` alongside any extra entries in `allowed_hosts` and `public_url`.
