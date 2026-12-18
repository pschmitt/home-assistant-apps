# Changelog

## 0.1.1

- Add the `chain_certs` option to serve only the first certificates of the chain, so a Let's Encrypt chain fits the scale's 4096 byte limit.

## 0.1.0

- Initial release: the official YourOwnWeigh server image with a Caddy TLS terminator, certificate from `/ssl`, and an optional HTTP listener for HTTP-only scales.
