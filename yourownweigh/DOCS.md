# YourOwnWeigh Home Assistant App

Runs the [YourOwnWeigh](https://github.com/TomAnthony/YourOwnWeigh) server. Weigh-ins are stored in `/data/yow.sqlite3`, so they are part of the app's backups.

The upstream image speaks plain HTTP, and the scale firmware only connects to HTTPS on port 443. This app therefore puts Caddy in front of the server: Caddy listens on `8443/tcp` (published as host port `443`), uses a certificate from Home Assistant's `/ssl` folder and forwards to the server.

## Setup

1. Pick a DNS name for the server and point it at your Home Assistant host. The scale and your browser both use this name.
2. Put a certificate chain and its key for that name into the Home Assistant `/ssl` folder, for example `yow-fullchain.pem` and `yow-privkey.pem`.
   - Use a certificate your browser and the bridge trust. The bridge verifies it.
   - Keep the chain under 4096 bytes. An ECDSA certificate with a short chain fits.
   - With the Let's Encrypt app, use the DNS challenge (the scale cannot answer an HTTP challenge for you), an ECDSA key, and its `certfile` and `keyfile` options with names other than `fullchain.pem` and `privkey.pem` if other apps use those. Its chain can include a cross-signed root and then exceeds 4096 bytes: set `chain_certs` to `2` (your certificate plus its intermediate).
3. In the app options set `public_hostname`, `certfile`, `keyfile` and, if needed, `chain_certs`, then start the app.
4. Read the one-time bootstrap token from the app log, or from `/data/bootstrap-token.txt`. Open `https://<public_hostname>/` and create the admin account with it.

Port `443` of the Home Assistant host must be free. Opening the app by IP address does not work: the server rejects every Host header except `public_hostname`.

After renewing the certificate, restart the app. It copies the files at start.

## Scale and bridge

Importing a scale and flashing its firmware runs through the **Firmware Bridge** page of the web app. The bridge is a small program (`yow-bridge`, from the upstream repository) that you run on a machine with Bluetooth near the scale, and it connects to the server over HTTPS. It is not part of this app. Follow the [upstream README](https://github.com/TomAnthony/YourOwnWeigh#readme) and read its warnings first: a firmware update can brick the scale.

## HTTP-only scales

Some scales (WS-30, or a Body Cardio before the HTTPS firmware) cannot do HTTPS. For them, enable `http_scale_listener` and map `8082/tcp` to `80` in the **Network** section. This route answers only the scale's own upload requests over plain HTTP; the dashboard and the API stay on HTTPS. Point the scale at `public_hostname`, not at the IP, and resolve it to the Home Assistant host on your LAN. Do not forward port 80 from the internet.

## Reading weigh-ins in Home Assistant

The server has a read-only [Readings API](https://github.com/TomAnthony/YourOwnWeigh/blob/main/contracts/readings/v1/README.md). Use HTTP Basic authentication with the user `reader` and the Sync API password, for example from a REST sensor:

```yaml
sensor:
  - platform: rest
    name: Weight
    resource: https://yow.example.org/api/users/<user>/weights
    username: reader
    password: !secret yow_sync_password
```

Do not use the `health-sync` endpoints from Home Assistant: they acknowledge, and so consume, readings.
