# [1.7.3] - 2026-12-04

## Changed

- Update zabbix to v8

# [1.7.1] - 2025-12-29

## Changed

- Zabbix-Agent 7.4.6

# [1.7.0] - 2025-11-11

## Changed

- Rebase container image on Alpine Edge
- Zabbix-Agent 7.4

# [1.6.1] - 2025-01-12

## Fixed

- Fix UserParameter value check
- To detect host interface metrics container needs to run in host network

# [1.6.0] - 2025-01-11

## Changed

- Drop unnecessary permissions

## Added

- Add configurable UserParameter option

# [1.5] - 2023-07-09

## Changed

- Split Server and ServerActive variables, this will reset ServerActive to default, as the variable didn't exist before

## Added

- Make TLS PSK variables configurable
