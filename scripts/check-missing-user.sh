#!/usr/bin/env bash
# Session check: a cookie whose user was removed from the database must count as signed out.
# Needs a dev server on a THROWAWAY SQLite database (same setup as smoke-auth.sh), and the
# same DATABASE_URL here, because it deletes the test user it just created:
#   DATABASE_URL="file:./smoke.db" bash scripts/check-missing-user.sh
set -u
case "${DATABASE_URL:-}" in *smoke*.db) ;; *) echo "Refusing: DATABASE_URL must be a throwaway file named *smoke*.db"; exit 2;; esac
B="${BASE_URL:-http://localhost:3123}"; J="Content-Type: application/json"; D=$(mktemp -d); P="Passw0rd!x"
pass=0; fail=0
check() { if [ "$2" = "$3" ]; then pass=$((pass+1)); echo "ok   $1"; else fail=$((fail+1)); echo "FAIL $1 (want $2, got $3)"; fi; }
code() { curl -s -o "$D/body" -w '%{http_code}' "$@"; }
has() { grep -q "$1" "$D/body" && echo yes || echo no; }
login() { local t; t=$(curl -s -c "$1" -b "$1" "$B/api/auth/csrf" | sed -E 's/.*"csrfToken":"([^"]+)".*/\1/')
  curl -s -o /dev/null -c "$1" -b "$1" -X POST "$B/api/auth/callback/credentials" --data-urlencode "csrfToken=$t" --data-urlencode "email=$2" --data-urlencode "password=$3" --data-urlencode "json=true"; }

login "$D/admin" admin "${SEED_ADMIN_PASSWORD:-admin}"
U="gone$RANDOM$RANDOM@example.com"
code -X POST -H "$J" -d "{\"email\":\"$U\",\"password\":\"$P\",\"name\":\"Gone\"}" "$B/api/auth/register" >/dev/null
code -b "$D/admin" "$B/api/admin/users" >/dev/null
ID=$(grep -oE "\"id\":\"[^\"]+\",\"email\":\"$U\"" "$D/body" | head -1 | sed -E 's/"id":"([^"]+)".*/\1/')
code -b "$D/admin" -X PATCH -H "$J" -d "{\"id\":\"$ID\",\"status\":\"ACTIVE\",\"role\":\"MANAGER\"}" "$B/api/admin/users" >/dev/null
login "$D/u" "$U" "$P"
NOTE='{"title":"t","body":"b"}'
MAN='{"data":{"title":"T","chapters":[{"id":"c1"}]}}'
check "before: user is signed in" 200 "$(code -b "$D/u" "$B/api/manuals")"

printf '%s' "DELETE FROM \"User\" WHERE \"id\" = '$ID';" | PRISMA_HIDE_UPDATE_MESSAGE=1 npx prisma db execute --stdin --schema prisma/schema.prisma >/dev/null || { echo "FAIL could not delete the test user"; exit 1; }

# The old cookie still says ACTIVE + MANAGER; the server must not believe it.
check "old cookie: read is 401" 401 "$(code -b "$D/u" "$B/api/manuals")"
check "old cookie: create manual is 401, not a 500" 401 "$(code -b "$D/u" -X POST -H "$J" -d "$MAN" "$B/api/manuals")"
check "old cookie: create note is 401, not a 500" 401 "$(code -b "$D/u" -X POST -H "$J" -d "$NOTE" "$B/api/notes")"
check "session refresh works" 200 "$(code -c "$D/u" -b "$D/u" "$B/api/auth/session")"
check "session reports MISSING" yes "$(has '"status":"MISSING"')"
check "session has no permissions left" no "$(has '"canEdit":true')"
check "refreshed cookie: API is 401" 401 "$(code -b "$D/u" "$B/api/manuals")"
check "refreshed cookie: page goes to sign-in" yes "$(curl -s -o /dev/null -w '%{redirect_url}' -b "$D/u" "$B/dashboard" | grep -q '/login?expired=1' && echo yes || echo no)"
check "sign-in page opens (no redirect loop)" 200 "$(code -b "$D/u" "$B/login?expired=1")"
check "other users unaffected (admin)" 200 "$(code -b "$D/admin" "$B/api/admin/users")"
rm -rf "$D"
echo "== $pass passed, $fail failed"
[ "$fail" = 0 ]
