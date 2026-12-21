# Changelog

## 0.2.6

- Update ghcr.io/tomanthony/yourownweigh docker tag to v0.6.1

## 0.2.5

- Update ghcr.io/tomanthony/yourownweigh docker tag to v0.6.0

## 0.2.4

- The `sync_password` option is now enforced at every start, not only when the admin account is created. The app tests the `reader` login and sets the password through the settings form when it does not match. An empty option switches the Sync and Readings APIs back to the admin password.

## 0.2.3

- Give the fields of the `users` option readable names and descriptions in the configuration UI.

## 0.2.2

- Fix the user sync on YourOwnWeigh 0.5.0: the list of existing users is read from the admin page, because the Readings API does not list users in that release.

## 0.2.1

- The app now also updates existing users at start: name, height, birth date, sex and reference weight are set from the `users` option. The users' scales are kept.

## 0.2.0

- Add the `admin_password`, `sync_password` and `users` options: the app creates the admin account and the configured users at start, so no browser step is needed.
- The server's first-run bootstrap token is no longer printed to the app log.

## 0.1.1

- Add the `chain_certs` option to serve only the first certificates of the chain, so a Let's Encrypt chain fits the scale's 4096 byte limit.

## 0.1.0

- Initial release: the official YourOwnWeigh server image with a Caddy TLS terminator, certificate from `/ssl`, and an optional HTTP listener for HTTP-only scales.
