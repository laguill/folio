#!/usr/bin/env bash
# Checks that Folio's GitHub Actions workflows follow the CI security rules.
# Usage: scripts/check-workflows.sh [workflows-dir]
set -euo pipefail

dir="${1:-.github/workflows}"
if [ ! -d "$dir" ]; then
  echo "check-workflows: workflows directory not found: $dir" >&2
  exit 1
fi

failed=0

report() {
  echo "check-workflows: $1" >&2
  failed=1
}

found=0
for file in "$dir"/*.yml "$dir"/*.yaml; do
  [ -e "$file" ] || continue
  found=1

  # Dangerous triggers hand the base repository's context to untrusted code.
  while IFS= read -r match; do
    [ -n "$match" ] || continue
    report "$file:${match%%:*}: forbidden trigger or reference to pull_request_target/workflow_run"
  done < <(grep -nE '^[[:space:]]*[^#]*(pull_request_target|workflow_run)' "$file" || true)

  # Every action reference must be pinned to a full commit SHA.
  while IFS= read -r raw; do
    [ -n "$raw" ] || continue
    lineno="${raw%%:*}"
    line="${raw#*:}"
    value="$(printf '%s\n' "$line" |
      sed -E 's/^[[:space:]]*(-[[:space:]]+)?uses:[[:space:]]*//; s/[[:space:]]+#.*$//; s/^["'\'']//; s/["'\'']$//; s/[[:space:]]+$//')"
    if [ -z "$value" ]; then
      report "$file:$lineno: empty uses reference"
    elif [[ "$value" == ./* ]]; then
      continue
    elif ! [[ "$value" =~ ^[^@]+@[0-9a-f]{40}$ ]]; then
      report "$file:$lineno: action must be pinned to a 40-character commit SHA: $value"
    fi
  done < <(grep -nE '^[[:space:]]*(-[[:space:]]+)?uses:' "$file" || true)

  # A workflow must declare top-level permissions and keep them read-only.
  perm_line="$(grep -nE '^permissions:' "$file" | head -n 1 || true)"
  if [ -z "$perm_line" ]; then
    report "$file: missing top-level permissions block"
  else
    lineno="${perm_line%%:*}"
    value="$(printf '%s\n' "${perm_line#*:}" | sed -E 's/^permissions:[[:space:]]*//; s/[[:space:]]+#.*$//; s/[[:space:]]+$//')"
    if [ "$value" = "write-all" ] || [[ "$value" == *write* ]]; then
      report "$file:$lineno: top-level permissions must not grant write access: $value"
    fi
  fi
done

if [ "$found" -eq 0 ]; then
  echo "check-workflows: no workflow files found in $dir" >&2
  exit 1
fi

if [ "$failed" -ne 0 ]; then
  exit 1
fi

echo "check-workflows: ok ($dir)"
