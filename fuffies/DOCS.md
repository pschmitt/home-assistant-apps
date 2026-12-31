# Fuffies

## Setup

1. Put your Beancount ledger at `/share/fuffies/main.beancount` (for example
   with the Samba app), or set the `ledger` option to where it is. Without one,
   the app makes a small ledger with common accounts to begin with.
2. Start the app and open **Fuffies** in the sidebar.

Fuffies only reads a ledger that exists. What you decide in the app (categories, rules,
limits, goals, tokens) is kept in the app's own data, which Home Assistant
backs up. The ledger and the inbox under `/share` belong to the `share`
folder of the backup.

The app runs as uid 1000, so the ledger and the files it includes must be
readable by everybody or by that user.

## Options

| Option | Meaning |
|---|---|
| `ledger` | path of the ledger under `/share` or `/config` |
| `inbox` | folder under `/share` or `/config` for files added in the app; empty to take none |
| `sensors` | balance sensors of bank accounts and coin wallets, one per line |
| `folders` | folders under `/share`, `/media` or `/config` whose statements are read as they arrive |
| `allowed_hosts` | host names people use for the direct port |
| `oidc.issuer_url` | OpenID Connect issuer, for the direct port |
| `oidc.client_id` | client id, `fuffies` by default |
| `oidc.client_secret` | client secret |
| `logos.*` | keys of logo.dev or Brandfetch, to show the logos of shops and banks |
| `ai.url` | server with an OpenAI-compatible API for PDF statements that Fuffies cannot read by itself, such as scans, for example `http://192.0.2.10:11434/v1`; it gets their full text. Empty: these files are left out |
| `ai.model`, `ai.key` | name of its model, and its key if it needs one |

`/config` is this app's own configuration folder (`addon_configs/..._fuffies`
as other apps see it), not the folder of Home Assistant itself.

## Transactions from Home Assistant

If Home Assistant already reads your bank accounts, name their balance sensors
in `sensors`. Fuffies reads them through the Supervisor, so no access token is
needed:

```yaml
sensors:
  - sensor.checking_balance
  - sensor.savings_balance = Assets:Bank:Savings
```

New transactions show up within ten minutes and are replaced by the ledger's own
later. See
[Sources and files](https://github.com/pschmitt/fuffies/blob/main/docs/sources.md).

## Who can see it

In the sidebar, Home Assistant signs you in. Fuffies has no separate accounts:
everybody who can open it sees everything. The app is for administrators only.
An old Home Assistant hides the panel from others but does not refuse them, so
keep the Supervisor up to date.

## Direct port

To open Fuffies outside Home Assistant:

1. Register a confidential client with PKCE (S256) at your OpenID Connect
   provider, with the redirect address `https://<host name>/auth/callback`.
   Limit it to the people who may see your money.
2. Set the `oidc` options and add the host name to `allowed_hosts`.
3. Set a port for `5050/tcp` under **Network** and put a reverse proxy with
   TLS in front of it. Sign-in does not work over plain HTTP.
