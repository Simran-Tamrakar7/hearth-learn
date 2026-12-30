#!/usr/bin/env bash
# Migration check for saved manuals (ManualContent → Manual table).
# Needs a dev server on a THROWAWAY database (same setup as smoke-auth.sh):
#   DATABASE_URL=file:./smoke.db npx prisma db push && npx next dev -p 3123
#   DATABASE_URL=file:./smoke.db bash scripts/check-manual-migration.sh
# Seeds old-format rows for a fresh learner, then checks: dry run writes nothing,
# the learner's manual becomes PRIVATE + owned by them, content is unchanged,
# old rows are kept, a second run creates nothing, other users can't see it.
set -u
B="${BASE_URL:-http://localhost:3123}"; J="Content-Type: application/json"; D=$(mktemp -d); P="Passw0rd!x"
pass=0; fail=0
check() { if [ "$2" = "$3" ]; then pass=$((pass+1)); echo "ok   $1"; else fail=$((fail+1)); echo "FAIL $1 (want $2, got $3)"; fi; }
code() { curl -s -o "$D/body" -w '%{http_code}' "$@"; }
login() { curl -s -c "$1" -b "$1" "$B/api/auth/csrf" > "$D/csrf"; local t; t=$(sed -E 's/.*"csrfToken":"([^"]+)".*/\1/' "$D/csrf");
  curl -s -c "$1" -b "$1" -X POST -H "Content-Type: application/x-www-form-urlencoded" --data-urlencode "csrfToken=$t" --data-urlencode "identifier=$2" --data-urlencode "email=$2" --data-urlencode "password=$3" "$B/api/auth/callback/credentials" -o /dev/null; }
sql() { printf '%s' "$1" | PRISMA_HIDE_UPDATE_MESSAGE=1 npx prisma db execute --stdin --schema prisma/schema.prisma >/dev/null || { echo "FAIL could not write test rows"; exit 1; }; }

login "$D/admin" admin "${SEED_ADMIN_PASSWORD:-admin}"
U="mig$RANDOM@example.com"; U2="migb$RANDOM@example.com"
for u in "$U" "$U2"; do code -X POST -H "$J" -d "{\"email\":\"$u\",\"password\":\"$P\",\"name\":\"Mig\"}" "$B/api/auth/register" >/dev/null; done
code -b "$D/admin" "$B/api/admin/users" >/dev/null
id_of() { grep -oE "\"id\":\"[^\"]+\",\"email\":\"$1\"" "$D/body" | head -1 | sed -E 's/"id":"([^"]+)".*/\1/'; }
ID=$(id_of "$U"); ID2=$(id_of "$U2")
for i in "$ID" "$ID2"; do code -b "$D/admin" -X PATCH -H "$J" -d "{\"id\":\"$i\",\"status\":\"ACTIVE\",\"role\":\"MANAGER\"}" "$B/api/admin/users" >/dev/null; done

S="old-notes-$RANDOM"
MAN="[{\"id\":\"manual-$S\",\"slug\":\"$S\",\"title\":\"Old Notes\",\"category\":\"Foundations\",\"chapters\":[{\"id\":\"c1\",\"title\":\"Ch one\",\"contentMarkdown\":\"KEEP-THIS-TEXT\"},{\"id\":\"c2\",\"title\":\"Ch two\"}]}]"
ESC=$(printf '%s' "$MAN" | sed "s/'/''/g")
sql "INSERT INTO \"ManualContent\" (\"userId\",\"key\",\"value\",\"updatedAt\") VALUES ('$ID','hearth_user_manuals_v1','$ESC',CURRENT_TIMESTAMP);"
sql "INSERT INTO \"ManualContent\" (\"userId\",\"key\",\"value\",\"updatedAt\") VALUES ('$ID','hearth_manual_custom_data_manual-$S','{\"tags\":[\"old-tag\"]}',CURRENT_TIMESTAMP);"
sql "INSERT INTO \"ManualContent\" (\"userId\",\"key\",\"value\",\"updatedAt\") VALUES ('$ID','hearth_manual_custom_data_manual-cypress','{\"title\":\"learner edit\"}',CURRENT_TIMESTAMP);"

check "dry run (admin)" 200 "$(code -b "$D/admin" "$B/api/admin/manuals/migrate")"
grep -q "\"from\":\"$S\"" "$D/body" && check "dry run lists the learner manual" yes yes || check "dry run lists the learner manual" yes no
grep -q "personal edit to an official manual" "$D/body" && check "dry run: learner edit of built-in not applied" yes yes || check "dry run: learner edit of built-in not applied" yes no
check "dry run wrote nothing" 404 "$(code -b "$D/admin" "$B/api/manuals/$S")"

login "$D/u" "$U" "$P"; login "$D/u2" "$U2" "$P"
check "learner list (runs migration)" 200 "$(code -b "$D/u" "$B/api/manuals")"
check "migrated manual readable by owner" 200 "$(code -b "$D/u" "$B/api/manuals/$S")"
grep -q '"visibility":"PRIVATE"' "$D/body" && check "migrated as PRIVATE" yes yes || check "migrated as PRIVATE" yes no
grep -q "\"ownerId\":\"$ID\"" "$D/body" && check "owner preserved" yes yes || check "owner preserved" yes no
grep -q 'KEEP-THIS-TEXT' "$D/body" && grep -q '"c2"' "$D/body" && check "chapters + content intact" yes yes || check "chapters + content intact" yes no
grep -q 'old-tag' "$D/body" && check "old edits folded in" yes yes || check "old edits folded in" yes no
check "other learner cannot see it" 404 "$(code -b "$D/u2" "$B/api/manuals/$S")"
code -b "$D/u" "$B/api/manuals/cypress" >/dev/null; grep -q 'learner edit' "$D/body" && check "learner's built-in edit NOT published" no yes || check "learner's built-in edit NOT published" no no
code -b "$D/u" "$B/api/manuals/content" >/dev/null; grep -q 'hearth_user_manuals_v1' "$D/body" && check "old rows kept (not deleted)" yes yes || check "old rows kept (not deleted)" yes no
check "owner deletes migrated manual" 200 "$(code -b "$D/u" -X DELETE "$B/api/manuals/$S")"
code -b "$D/u" "$B/api/manuals" >/dev/null
check "second run does not bring it back" 404 "$(code -b "$D/u" "$B/api/manuals/$S")"
check "real run (admin) is idempotent" 200 "$(code -b "$D/admin" -X POST "$B/api/admin/manuals/migrate")"
check "still gone after admin run" 404 "$(code -b "$D/u" "$B/api/manuals/$S")"
echo "== $pass passed, $fail failed"
[ "$fail" = 0 ]
