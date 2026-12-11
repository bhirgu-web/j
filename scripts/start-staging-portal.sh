#!/usr/bin/env bash
set -euo pipefail

if [[ "$#" -ne 1 ]]; then
  echo "Usage: bash scripts/start-staging-portal.sh <pnpm-workspace-package>" >&2
  exit 64
fi

: "${API_ORIGIN:?API_ORIGIN must be provided by the staging API service reference}"

API_BASE="${API_ORIGIN%/}/api/v1"
export API_INTERNAL_BASE_URL="$API_BASE"
export API_BASE_URL="$API_BASE"

exec pnpm --filter "$1" start
