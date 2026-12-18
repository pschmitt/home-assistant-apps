# YourOwnWeigh Home Assistant App

Runs the [YourOwnWeigh](https://github.com/TomAnthony/YourOwnWeigh) server. Weigh-ins are stored in `/data/yow.sqlite3`, so they are part of the app's backups.

The upstream image speaks plain HTTP, and the scale firmware only connects to HTTPS on port 443. This app therefore puts Caddy in front of the server: Caddy listens on `8443/tcp` (published as host port `443`), uses a certificate from Home Assistant's `/ssl` folder and forwards to the server.

## Setup

1. Pick a DNS name for the server and point it at your Home Assistant host. The scale and your browser both use this name.
2. Put a certificate chain and its key for that name into the Home Assistant `/ssl` folder, for example `yow-fullchain.pem` and `yow-privkey.pem`.
   - Use a certificate your browser and the bridge trust. The bridge verifies it.
   - Keep the chain under 4096 bytes. An ECDSA certificate with a short chain fits.
   - With the Let's Encrypt app, use the DNS challenge (the scale cannot answer an HTTP challenge for you), an ECDSA key, and its `certfile` and `keyfile` options with names other than `fullchain.pem` and `privkey.pem` if other apps use those. Its chain can include a cross-signed root and then exceeds 4096 bytes: set `chain_certs` to `3` (your certificate, its intermediate and the cross-signed root, which a client that lacks the root needs to verify it) or to `2`.
3. In the app options set `public_hostname`, `certfile`, `keyfile`, `chain_certs` if needed, and `admin_password` (see below), then start the app.

Port `443` of the Home Assistant host must be free. Opening the app by IP address does not work: the server rejects every Host header except `public_hostname`.

After renewing the certificate, restart the app. It copies the files at start.

## Admin account and users

The server has no admin API, so the app drives the same forms as the web UI, over loopback, at every start:

- `admin_password`: when the server has no admin account yet, the app creates it with this password. Without it, create the account yourself in the web UI with the bootstrap token from `/data/bootstrap-token.txt` (the app does not print it to the log).
- `sync_password` (optional): a separate password for the Sync API and the Readings API (user `reader`). Without it they use `admin_password`. The app checks the `reader` login at every start and sets the password through the settings form when it does not match, so the option is enforced. Removing the option switches the APIs back to the admin password.
- `users`: people to create. Each has `name`, `short_name` (1 to 3 letters or digits, unique), `height_cm`, `birth_date` (`YYYY-MM-DD`), `sex` (`male` or `female`) and `reference_weight_kg`. At every start the app creates a missing user, and sets all of these fields on a user whose short name already exists, so web UI edits of them are overwritten. The user's scales are kept. Removing an entry does not delete the user, and the short name is the key: to change it, edit the user in the web UI and the option.
  - The server updates the reference weight from the latest weigh-in on its own. The option resets it at every app start, until the next weigh-in.

```yaml
admin_password: <your password>
users:
  - name: Jane Doe
    short_name: JD
    height_cm: 170
    birth_date: "1990-01-31"
    sex: female
    reference_weight_kg: 65
```

Things to know:

- App options are stored unencrypted in the Supervisor configuration and in Home Assistant backups. Keep the password in your password manager as the source of truth.
- Changing `admin_password` later does not change the account's password, because the setup form works only once. The app logs a warning when it cannot sign in. Change the password in the web UI too.
- The forms are HTML, so a YourOwnWeigh update can break the provisioning. The app logs the failure and keeps serving.
- Not covered: enrolling a scale and assigning it to users. Both need the scale and the bridge (next section).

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
