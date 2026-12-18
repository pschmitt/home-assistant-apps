# YourOwnWeigh

Home Assistant app for [YourOwnWeigh](https://github.com/TomAnthony/YourOwnWeigh), a self-hosted server that Withings scales upload their weigh-ins to instead of the Withings cloud.

The app wraps the official image (`ghcr.io/tomanthony/yourownweigh`) with a [Caddy](https://caddyserver.com) TLS terminator, because the scale only talks HTTPS on port 443. See [DOCS.md](DOCS.md) for setup.
