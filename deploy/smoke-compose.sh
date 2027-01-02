#!/usr/bin/env bash
# Run only on an isolated Linux test worker; never point this at a real installation.
set -euo pipefail
export SPRIQ_DOMAIN=spriq.example.test SPRIQ_RELEASE="smoke-${GITHUB_SHA:-local}" SPRIQ_BIND_ADDRESS=127.0.0.1
job="spriq-ci-${GITHUB_RUN_ID:-$$}"
tmp="$(mktemp -d)"
dc=(docker compose --project-name "$job" -f compose.production.yaml -f deploy/compose.ci.yaml)
# All volumes belong only to this unique, disposable Compose project.
cleanup() { "${dc[@]}" down --volumes --remove-orphans >/dev/null 2>&1 || true; rm -f "$tmp"/{ca.pem,cookies,register.json,me.json,index,headers,manifest}; rmdir "$tmp" 2>/dev/null || true; }
trap cleanup EXIT
"${dc[@]}" config --quiet
"${dc[@]}" build web api
"${dc[@]}" up --no-build --pull never --wait --wait-timeout 180
"${dc[@]}" cp web:/data/caddy/pki/authorities/local/root.crt "$tmp/ca.pem"
url="https://$SPRIQ_DOMAIN"
client=(curl -fsS --noproxy '*' --cacert "$tmp/ca.pem" --resolve "$SPRIQ_DOMAIN:443:127.0.0.1" --max-time 12)
"${client[@]}" -H 'Accept: text/html' -D "$tmp/headers" "$url/learning/lesson" -o "$tmp/index"
grep -q '<div id="root"></div>' "$tmp/index"
grep -iq '^cache-control: no-cache' "$tmp/headers"
asset="$(grep -oE '/assets/[^"]+\.js' "$tmp/index" | head -1)"
"${client[@]}" -D "$tmp/headers" "$url$asset" -o /dev/null
grep -iq 'cache-control: .*immutable' "$tmp/headers"
"${client[@]}" "$url/api/health" | python3 -c 'import json,sys; assert json.load(sys.stdin)["localExecEnabled"] is False'
"${client[@]}" "$url/sw.js" -D "$tmp/headers" -o /dev/null
grep -iq '^cache-control: no-cache' "$tmp/headers"
test "$(curl -sS --noproxy '*' --cacert "$tmp/ca.pem" --resolve "$SPRIQ_DOMAIN:443:127.0.0.1" -o /dev/null -w '%{http_code}' "$url/assets/missing.js")" = 404
# Verify enabled browser-Python is backed by the local SHA-checked mirror, not a CDN fallback.
python3 -c 'import json; d=json.load(open("src/services/pyodideAssets.json")); print("\n".join(x["sha256"]+" "+d["localPath"]+x["name"] for x in d["assets"]))' > "$tmp/manifest"
while read -r sha path; do test "$("${client[@]}" "$url$path" | sha256sum | cut -d' ' -f1)" = "$sha"; done < "$tmp/manifest"
# Synthetic account only. The password/cookie values are not printed to logs.
umask 077
acct="smoke$RANDOM$RANDOM"
python3 -c 'import json,secrets,sys;u=sys.argv[1];print(json.dumps({"username":u,"email":u+"@example.invalid","password":secrets.token_urlsafe(24)}))' "$acct" > "$tmp/register.json"
"${client[@]}" -c "$tmp/cookies" -H "Origin: $url" -H 'Content-Type: application/json' --data-binary @"$tmp/register.json" "$url/api/auth/register" |
  python3 -c 'import json,sys; x=json.load(sys.stdin); assert "token" not in x and "sessionToken" not in x'
grep -q '__Host-spriq_session' "$tmp/cookies"
"${dc[@]}" up --force-recreate --no-deps --wait --wait-timeout 120 api
"${client[@]}" -b "$tmp/cookies" "$url/api/auth/me" > "$tmp/me.json"
python3 -c 'import json,sys;x=json.load(open(sys.argv[1]));assert x["authenticated"] and x["user"]["username"]==sys.argv[2]' "$tmp/me.json" "$acct"
"${dc[@]}" exec -T api python -c "import os; from pathlib import Path; assert os.geteuid()==10001; assert not os.access('/opt/spriq/backend/main.py',os.W_OK); assert (Path('/var/lib/spriq')/'spriq_users.db').is_file()"
echo 'Verified local TLS, production proxy, PWA and Python assets, secured session and persistent synthetic account after API recreation.'
