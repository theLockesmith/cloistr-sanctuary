#!/bin/sh
# Fail-closed runtime config: the image must never fall back to production.
#
#   scripts/test-config-fail-closed.sh <image>
#
# 1. Run with no CLOISTR_* env: /config.js must name no cloistr.xyz host and
#    must not leak an unsubstituted ${CLOISTR_...} placeholder.
# 2. Run with every CLOISTR_* env set to a staging value: /config.js must carry
#    exactly those values.
set -eu
IMAGE=${1:?usage: $0 <image>}
PORT=${PORT:-18080}
fail=0
check() { if eval "$2"; then echo "PASS $1"; else echo "FAIL $1"; fail=1; fi; }

serve() {  # serve <name> [docker -e args...]; prints /config.js
  name=$1; shift
  docker run -d --rm --name "$name" -p "127.0.0.1:$PORT:8080" "$@" "$IMAGE" >/dev/null
  i=0; until curl -fs "http://127.0.0.1:$PORT/health" >/dev/null 2>&1; do i=$((i+1)); [ $i -lt 50 ] || break; sleep 0.2; done
  curl -fs "http://127.0.0.1:$PORT/config.js"
  docker stop "$name" >/dev/null
}

bare=$(serve sanctuary-failclosed-bare)
echo "no env:   $bare"
check "no production host without env" '! printf %s "$bare" | grep -q "cloistr\.xyz"'
check "no unsubstituted placeholder"   '! printf %s "$bare" | grep -q "\${"'

set -- -e CLOISTR_RELAY_URL=wss://relay.stage.test -e CLOISTR_SIGNER_URL=https://signer.stage.test \
  -e CLOISTR_BLOSSOM_URL=https://files.stage.test -e CLOISTR_DISCOVERY_URL=https://discover.stage.test \
  -e CLOISTR_APP_URL=https://stage.test -e CLOISTR_ENVIRONMENT=staging
for s in space tasks pages stash email vault me relay discover; do
  set -- "$@" -e "CLOISTR_SVC_$(echo $s | tr a-z A-Z)=https://$s.stage.test"
done
env_js=$(serve sanctuary-failclosed-env "$@")
echo "with env: $env_js"
check "relay from env"    'printf %s "$env_js" | grep -q "\"relayUrl\":\"wss://relay.stage.test\""'
check "signer from env"   'printf %s "$env_js" | grep -q "\"signerUrl\":\"https://signer.stage.test\""'
check "environment from env" 'printf %s "$env_js" | grep -q "\"environment\":\"staging\""'
for s in space tasks pages stash email vault me relay discover; do
  check "service $s from env" "printf %s \"\$env_js\" | grep -q '\"$s\":\"https://$s.stage.test\"'"
done
check "no production host with env" '! printf %s "$env_js" | grep -q "cloistr\.xyz"'
exit $fail
