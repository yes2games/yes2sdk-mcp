#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
log=$(mktemp "${TMPDIR:-/tmp}/checks.XXXXXX")
trap 'rm -f "$log"' EXIT

step() {
  local name=$1 began=$SECONDS rc=0
  shift
  "$@" >"$log" 2>&1 </dev/null || rc=$?
  if [ "$rc" -eq 0 ]; then
    echo "ok    $((SECONDS - began))s  $name"
    return 0
  fi
  cat "$log"
  echo "FAIL  $((SECONDS - began))s  $name: $*"
  [ "$rc" -ne 127 ] || exit 2
  exit 1
}

step install npm ci
step build npm run build
step test npm test
step smoke node scripts/smoke-test.mjs
echo "passed in ${SECONDS}s"
