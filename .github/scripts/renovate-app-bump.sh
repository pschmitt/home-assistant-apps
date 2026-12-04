#!/usr/bin/env bash

# Release the apps a Renovate branch touches: bump the app version (unless
# Renovate already did, as for Tailscale), add a CHANGELOG entry and refresh
# derived pins (AIS-catcher source checksum). Run from the repository root
# on the Renovate branch; changes are left in the working tree.

usage() {
  cat <<EOF
Usage: $(basename "$0") BASE_REF MESSAGE

  BASE_REF  ref the branch is compared against (e.g. origin/main)
  MESSAGE   changelog line, e.g. the pull request title
EOF
}

app_dirs() {
  local base="$1"
  local file

  git diff --name-only "$base" HEAD -- |
    while IFS= read -r file
    do
      [[ "$file" == */* ]] || continue
      [[ "${file##*/}" == "CHANGELOG.md" ]] && continue
      printf '%s\n' "${file%%/*}"
    done | sort -u
}

config_file() {
  local app="$1"

  if [[ -f "${app}/config.json" ]]
  then
    printf '%s\n' "${app}/config.json"
  elif [[ -f "${app}/config.yaml" ]]
  then
    printf '%s\n' "${app}/config.yaml"
  else
    return 1
  fi
}

read_version() {
  # read_version json|yaml  (reads the config from stdin)
  local kind="$1"

  case "$kind" in
    json)
      jq -er .version
      ;;
    yaml)
      sed -nE 's/^version:[[:space:]]*"?([^"[:space:]]+)"?.*/\1/p' | head -n 1
      ;;
  esac
}

bump_last_component() {
  local version="$1"
  local last="${version##*.}"

  if [[ ! "$last" =~ ^[0-9]+$ ]]
  then
    printf 'Cannot bump version %s\n' "$version" >&2
    return 1
  fi

  if [[ "$version" == *.* ]]
  then
    printf '%s.%s\n' "${version%.*}" "$((last + 1))"
  else
    printf '%s\n' "$((last + 1))"
  fi
}

write_version() {
  local app="$1"
  local config="$2"
  local version="$3"

  # sed rather than jq, to keep the file's formatting
  case "$config" in
    *.json)
      sed -i -E "0,/\"version\":/s/(\"version\":[[:space:]]*\")[^\"]+\"/\\1${version}\"/" \
        "$config" || return 1
      ;;
    *.yaml)
      sed -i -E "s/^version:.*/version: ${version}/" "$config" || return 1
      ;;
  esac

  # Some Dockerfiles carry the version as a build arg default
  if [[ -f "${app}/Dockerfile" ]]
  then
    sed -i -E "s/^ARG BUILD_VERSION=.+/ARG BUILD_VERSION=${version}/" \
      "${app}/Dockerfile" || return 1
  fi
}

add_changelog() {
  local changelog="$1/CHANGELOG.md"
  local version="$2"
  local message="$3"
  local tmp
  local first_line

  [[ -f "$changelog" ]] || return 0

  if grep -qE "^[[:space:]]*#+ \[?${version//./\\.}\]?([[:space:]]|$)" "$changelog"
  then
    return 0
  fi

  tmp="$(mktemp)" || return 1
  first_line="$(head -n 1 "$changelog")"

  case "$first_line" in
    "# Changelog")
      # Keep-a-changelog style title, entries as "## X"
      {
        printf '%s\n\n## %s\n\n- %s\n' "$first_line" "$version" "$message"
        tail -n +2 "$changelog"
      } > "$tmp"
      ;;
    "# ["*)
      {
        printf '# [%s] - %s\n\n## Changed\n\n- %s\n\n' \
          "$version" "$(date -u +%Y-%m-%d)" "$message"
        cat "$changelog"
      } > "$tmp"
      ;;
    *)
      # Tailscale style: indented "  # X" headings
      {
        printf '  # %s\n  - %s\n\n' "$version" "$message"
        cat "$changelog"
      } > "$tmp"
      ;;
  esac

  mv "$tmp" "$changelog"
}

refresh_ais_catcher_checksum() {
  local merge_base="$1"
  local dockerfile="ais-catcher/Dockerfile"
  local pattern='s/^ARG AIS_CATCHER_COMMIT=([0-9a-f]{40})$/\1/p'
  local commit
  local base_commit
  local checksum

  [[ -f "$dockerfile" ]] || return 0

  commit="$(sed -nE "$pattern" "$dockerfile")"
  base_commit="$(git show "${merge_base}:${dockerfile}" | sed -nE "$pattern")"
  if [[ -z "$commit" || "$commit" == "$base_commit" ]]
  then
    return 0
  fi

  checksum="$(curl -fsSL "https://github.com/jvde-github/AIS-catcher/archive/${commit}.tar.gz" |
    sha256sum | cut -d ' ' -f 1)" || return 1

  if [[ ! "$checksum" =~ ^[0-9a-f]{64}$ ]]
  then
    printf 'Could not checksum AIS-catcher %s\n' "$commit" >&2
    return 1
  fi

  sed -i -E "s/^ARG AIS_CATCHER_SOURCE_SHA256=.*/ARG AIS_CATCHER_SOURCE_SHA256=${checksum}/" \
    "$dockerfile"
}

main() {
  case "${1:-}" in
    -h|--help)
      usage
      return 0
      ;;
  esac

  local base="${1:-}"
  local message="${2:-}"
  local app
  local config
  local base_version
  local version
  local merge_base

  if [[ -z "$base" || -z "$message" ]]
  then
    usage >&2
    return 2
  fi

  merge_base="$(git merge-base "$base" HEAD)" || return 1

  # "chore(deps): update foo to v1" -> "Update foo to v1"
  message="${message#*: }"
  message="${message^}"

  while IFS= read -r app
  do
    config="$(config_file "$app")" || continue

    if [[ "$app" == "ais-catcher" ]]
    then
      refresh_ais_catcher_checksum "$merge_base" || return 1
    fi

    version="$(read_version "${config##*.}" < "$config")" || return 1
    base_version="$(git show "${merge_base}:${config}" | read_version "${config##*.}")"

    if [[ "$version" == "$base_version" ]]
    then
      version="$(bump_last_component "$version")" || return 1
      write_version "$app" "$config" "$version" || return 1
      printf '%s: %s -> %s\n' "$app" "$base_version" "$version" >&2
    fi

    add_changelog "$app" "$version" "$message" || return 1
  done < <(app_dirs "$merge_base")
}

if [[ "${BASH_SOURCE[0]}" == "${0}" ]]
then
  main "$@"
fi

# vim: set ft=sh et ts=2 sw=2 :
