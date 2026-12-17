#!/usr/bin/env bash
# Smoke test for auth / roles / isolation against a running dev server.
B=${B:-http://localhost:3123}
D=$(mktemp -d)
pass=0; fail=0
check() { # name expected actual
  if [ "$2" = "$3" ]; then echo "PASS $1 ($3)"; pass=$((pass+1)); else echo "FAIL $1 expected=$2 got=$3 body=$(head -c 200 "$D/body" 2>/dev/null)"; fail=$((fail+1)); fi
}
code() { curl -s -o "$D/body" -w '%{http_code}' "$@"; }
login() { # jar email password
  rm -f "$1"
  local csrf
  csrf=$(curl -s -c "$1" -b "$1" "$B/api/auth/csrf" | sed -E 's/.*"csrfToken":"([^"]+)".*/\1/')
  curl -s -o /dev/null -c "$1" -b "$1" -X POST "$B/api/auth/callback/credentials" \
    --data-urlencode "csrfToken=$csrf" --data-urlencode "email=$2" --data-urlencode "password=$3" --data-urlencode "json=true"
  curl -s -b "$1" "$B/api/auth/session"
}
J='Content-Type: application/json'
U="smoke$RANDOM@example.com"; P="longpassword1"
PH=$(printf "98%08d" $(( (RANDOM*32768+RANDOM) % 100000000 )))  # local Nepali-style number

check "signed-out API is JSON 401" 401 "$(code "$B/api/notes")"
check "signed-out manual content is 401" 401 "$(code "$B/api/manuals/content")"
check "signed-out page redirects" 307 "$(code "$B/dashboard")"
check "signup short password" 400 "$(code -X POST -H "$J" -d "{\"email\":\"$U\",\"password\":\"abc\"}" "$B/api/auth/register")"
check "signup bad email" 400 "$(code -X POST -H "$J" -d "{\"email\":\"nope\",\"password\":\"$P\"}" "$B/api/auth/register")"
check "signup bad phone" 400 "$(code -X POST -H "$J" -d "{\"email\":\"$U\",\"password\":\"$P\",\"phone\":\"12ab\"}" "$B/api/auth/register")"
check "signup ok (with phone)" 201 "$(code -X POST -H "$J" -d "{\"email\":\"$U\",\"password\":\"$P\",\"name\":\"Smoke\",\"phone\":\"$PH\"}" "$B/api/auth/register")"
grep -q '"pending":true' "$D/body" && check "signup is pending" yes yes || check "signup is pending" yes no
check "signup duplicate (case)" 400 "$(code -X POST -H "$J" -d "{\"email\":\"$(echo $U | tr a-z A-Z)\",\"password\":\"$P\"}" "$B/api/auth/register")"
check "signup duplicate phone (+977 form)" 400 "$(code -X POST -H "$J" -d "{\"email\":\"x$U\",\"password\":\"$P\",\"phone\":\"+977 $PH\"}" "$B/api/auth/register")"
check "signup as admin username" 400 "$(code -X POST -H "$J" -d "{\"email\":\"admin\",\"password\":\"$P\"}" "$B/api/auth/register")"

S=$(login "$D/user" "$U" "$P"); echo "$S" | grep -q '"email"' && check "pending user cannot sign in" no yes || check "pending user cannot sign in" no no
S=$(login "$D/admin" admin admin); echo "$S" | grep -q '"role":"ADMIN"' && check "admin/admin signs in as ADMIN" yes yes || check "admin/admin signs in as ADMIN" yes "no:$S"

check "admin lists users" 200 "$(code -b "$D/admin" "$B/api/admin/users")"
UID_=$(grep -oE "\"id\":\"[^\"]+\",\"email\":\"$U\"" "$D/body" | head -1 | sed -E 's/"id":"([^"]+)".*/\1/')
[ -n "$UID_" ] && check "new user listed" yes yes || check "new user listed" yes no
check "cannot assign ADMIN role" 400 "$(code -b "$D/admin" -X PATCH -H "$J" -d "{\"id\":\"$UID_\",\"role\":\"ADMIN\"}" "$B/api/admin/users")"
check "approve user" 200 "$(code -b "$D/admin" -X PATCH -H "$J" -d "{\"id\":\"$UID_\",\"status\":\"ACTIVE\"}" "$B/api/admin/users")"
ADMIN_ID=$(curl -s -b "$D/admin" "$B/api/auth/session" | sed -E 's/.*"id":"([^"]+)".*/\1/')
check "admin cannot be downgraded" 400 "$(code -b "$D/admin" -X PATCH -H "$J" -d "{\"id\":\"$ADMIN_ID\",\"role\":\"USER\"}" "$B/api/admin/users")"

S=$(login "$D/user" "$U" "$P"); echo "$S" | grep -q '"status":"ACTIVE"' && check "approved user signs in" yes yes || check "approved user signs in" yes "no:$S"
S=$(login "$D/phone" "$PH" "$P"); echo "$S" | grep -q "\"email\":\"$U\"" && check "sign in with phone number" yes yes || check "sign in with phone number" yes "no:$S"
S=$(login "$D/phone" "+977-$PH" "$P"); echo "$S" | grep -q "\"email\":\"$U\"" && check "sign in with +977 phone" yes yes || check "sign in with +977 phone" yes "no:$S"
S=$(login "$D/phone" "$PH" "wrongpassword"); echo "$S" | grep -q '"email"' && check "phone + wrong password refused" no yes || check "phone + wrong password refused" no no
check "forgot by phone" 200 "$(code -X POST -H "$J" -d "{\"email\":\"$PH\"}" "$B/api/auth/forgot")"
grep -q '"sentTo":"s' "$D/body" && check "forgot shows masked email" yes yes || check "forgot shows masked email" yes no
grep -q "$U" "$D/body" && check "forgot never reveals full email" no yes || check "forgot never reveals full email" no no
check "forgot unknown phone is generic" 200 "$(code -X POST -H "$J" -d '{"email":"9800000001"}' "$B/api/auth/forgot")"
grep -q 'sentTo' "$D/body" && check "unknown phone: no sentTo" no yes || check "unknown phone: no sentTo" no no
check "user blocked from admin API" 403 "$(code -b "$D/user" "$B/api/admin/users")"
check "user blocked from openapi" 403 "$(code -b "$D/user" "$B/api/openapi")"
check "user redirected from /admin" 307 "$(code -b "$D/user" "$B/admin")"
check "user redirected from /api-docs" 307 "$(code -b "$D/user" "$B/api-docs")"
check "USER cannot write chapter files" 403 "$(code -b "$D/user" -X POST -H "$J" -d '{}' "$B/api/manuals/chapter")"
check "USER cannot use AI coach" 403 "$(code -b "$D/user" -X POST -H "$J" -d '{"input":"x"}' "$B/api/ai/coach")"
check "USER can read manual content" 200 "$(code -b "$D/user" "$B/api/manuals/content")"
check "USER (no permissions) cannot save manual content" 403 "$(code -b "$D/user" -X PUT -H "$J" -d '{"key":"hearth_manual_categories","value":"[]"}' "$B/api/manuals/content")"
check "USER quiz falls back offline" 200 "$(code -b "$D/user" -X POST -H "$J" -d '{"title":"t","content":"line one"}' "$B/api/ai/quiz")"
grep -q '"fallback":true' "$D/body" && check "quiz fallback flag" yes yes || check "quiz fallback flag" yes no

check "user creates note" 201 "$(code -b "$D/user" -X POST -H "$J" -d '{"title":"secret","body":"mine"}' "$B/api/notes")"
code -b "$D/admin" "$B/api/notes" >/dev/null; grep -q '"secret"' "$D/body" && check "admin cannot see user's note" no yes || check "admin cannot see user's note" no no
HL="hl-smoke-$RANDOM"
check "user creates highlight" 200 "$(code -b "$D/user" -X POST -H "$J" -d "{\"id\":\"$HL\",\"chapterId\":\"c1\",\"text\":\"hi\"}" "$B/api/highlights")"
check "other user cannot overwrite highlight" 404 "$(code -b "$D/admin" -X POST -H "$J" -d "{\"id\":\"$HL\",\"chapterId\":\"c1\",\"text\":\"hacked\"}" "$B/api/highlights")"
check "certificate for unknown trail" 404 "$(code -b "$D/user" -X POST -H "$J" -d '{"trailId":"nope"}' "$B/api/certificates/generate")"

check "make user EDITOR" 200 "$(code -b "$D/admin" -X PATCH -H "$J" -d "{\"id\":\"$UID_\",\"role\":\"EDITOR\"}" "$B/api/admin/users")"
MK=hearth_manual_categories
check "EDITOR saves manual preference" 200 "$(code -b "$D/user" -X PUT -H "$J" -d "{\"key\":\"$MK\",\"value\":\"[\\\"smoke-cat\\\"]\"}" "$B/api/manuals/content")"
check "manual preference read back" 200 "$(code -b "$D/user" "$B/api/manuals/content")"
grep -q 'smoke-cat' "$D/body" && check "saved preference is returned" yes yes || check "saved preference is returned" yes no
code -b "$D/admin" "$B/api/manuals/content" >/dev/null; grep -q 'smoke-cat' "$D/body" && check "other user cannot see preference" no yes || check "other user cannot see preference" no no
check "unknown manual key refused" 400 "$(code -b "$D/user" -X PUT -H "$J" -d '{"key":"hearth_theme","value":"{}"}' "$B/api/manuals/content")"
check "non-JSON preference refused" 400 "$(code -b "$D/user" -X PUT -H "$J" -d "{\"key\":\"$MK\",\"value\":\"not json\"}" "$B/api/manuals/content")"
check "preference deleted" 200 "$(code -b "$D/user" -X DELETE "$B/api/manuals/content?key=$MK")"
check "EDITOR cannot write official chapter files" 403 "$(code -b "$D/user" -X POST -H "$J" -d '{}' "$B/api/manuals/chapter")"
check "EDITOR still no AI" 403 "$(code -b "$D/user" -X POST -H "$J" -d '{"input":"x"}' "$B/api/ai/coach")"
check "grant AI permission" 200 "$(code -b "$D/admin" -X PATCH -H "$J" -d "{\"id\":\"$UID_\",\"permissions\":{\"canUseAI\":true}}" "$B/api/admin/users")"
c=$(code -b "$D/user" -X POST -H "$J" -d '{"input":"x"}' "$B/api/ai/coach"); [ "$c" = 503 ] || [ "$c" = 200 ] && check "AI allowed after grant (503=no key)" ok ok || check "AI allowed after grant" ok "$c"
check "turn AI room off" 200 "$(code -b "$D/admin" -X POST -H "$J" -d '{"features":{"aiCoach":false}}' "$B/api/admin/features")"
check "AI room off blocks user" 403 "$(code -b "$D/user" -X POST -H "$J" -d '{"input":"x"}' "$B/api/ai/coach")"
code -b "$D/admin" -X POST -H "$J" -d '{"features":{"aiCoach":true}}' "$B/api/admin/features" >/dev/null
check "admin sees openapi" 200 "$(code -b "$D/admin" "$B/api/openapi")"
check "admin opens /api-docs" 200 "$(code -b "$D/admin" "$B/api-docs")"
# ---- Manual visibility & ownership (shared vs private) ----
U2="smokeb$RANDOM@example.com"
code -X POST -H "$J" -d "{\"email\":\"$U2\",\"password\":\"$P\",\"name\":\"SmokeB\"}" "$B/api/auth/register" >/dev/null
code -b "$D/admin" "$B/api/admin/users" >/dev/null
UID2=$(grep -oE "\"id\":\"[^\"]+\",\"email\":\"$U2\"" "$D/body" | head -1 | sed -E 's/"id":"([^"]+)".*/\1/')
code -b "$D/admin" -X PATCH -H "$J" -d "{\"id\":\"$UID2\",\"status\":\"ACTIVE\",\"role\":\"MANAGER\"}" "$B/api/admin/users" >/dev/null
code -b "$D/admin" -X PATCH -H "$J" -d "{\"id\":\"$UID_\",\"role\":\"MANAGER\"}" "$B/api/admin/users" >/dev/null
login "$D/userb" "$U2" "$P" >/dev/null
M='{"title":"T","chapters":[{"id":"c1","title":"One"}]}'
check "admin creates SHARED manual" 201 "$(code -b "$D/admin" -X POST -H "$J" -d "{\"visibility\":\"SHARED\",\"slug\":\"smoke-shared-$RANDOM\",\"data\":$M}" "$B/api/manuals")"
SH=$(sed -E 's/.*"slug":"([^"]+)".*/\1/' "$D/body")
check "user A sees shared manual" 200 "$(code -b "$D/user" "$B/api/manuals/$SH")"
check "user B sees shared manual" 200 "$(code -b "$D/userb" "$B/api/manuals/$SH")"
check "learner cannot edit shared" 403 "$(code -b "$D/user" -X PUT -H "$J" -d "{\"baseVersion\":1,\"data\":$M}" "$B/api/manuals/$SH")"
check "learner cannot delete shared" 403 "$(code -b "$D/user" -X DELETE "$B/api/manuals/$SH")"
check "learner cannot publish shared" 403 "$(code -b "$D/user" -X POST -H "$J" -d "{\"visibility\":\"SHARED\",\"data\":$M}" "$B/api/manuals")"
check "learner cannot edit built-in" 403 "$(code -b "$D/user" -X PUT -H "$J" -d '{"baseVersion":0,"data":{"title":"x"}}' "$B/api/manuals/cypress")"
check "learner cannot write chapter files" 403 "$(code -b "$D/user" -X POST -H "$J" -d '{}' "$B/api/manuals/chapter")"
check "user A creates PRIVATE manual" 201 "$(code -b "$D/user" -X POST -H "$J" -d "{\"slug\":\"smoke-private-$RANDOM\",\"ownerId\":\"$UID2\",\"data\":$M}" "$B/api/manuals")"
PR=$(sed -E 's/.*"slug":"([^"]+)".*/\1/' "$D/body")
grep -q "\"ownerId\":\"$UID_\"" "$D/body" && check "owner comes from session, not body" yes yes || check "owner comes from session, not body" yes no
grep -q '"visibility":"PRIVATE"' "$D/body" && check "default visibility is PRIVATE" yes yes || check "default visibility is PRIVATE" yes no
check "user B cannot read A's private" 404 "$(code -b "$D/userb" "$B/api/manuals/$PR")"
code -b "$D/userb" "$B/api/manuals" >/dev/null; grep -q "$PR" "$D/body" && check "A's private not in B's list" no yes || check "A's private not in B's list" no no
check "user B cannot edit A's private" 404 "$(code -b "$D/userb" -X PUT -H "$J" -d "{\"baseVersion\":1,\"data\":$M}" "$B/api/manuals/$PR")"
check "user B cannot delete A's private" 404 "$(code -b "$D/userb" -X DELETE "$B/api/manuals/$PR")"
check "admin can view A's private" 200 "$(code -b "$D/admin" "$B/api/manuals/$PR")"
M2='{"title":"T2","chapters":[{"id":"c1","title":"One"},{"id":"c2","title":"Two"}]}'
check "A edits own private (add chapter)" 200 "$(code -b "$D/user" -X PUT -H "$J" -d "{\"baseVersion\":1,\"data\":$M2}" "$B/api/manuals/$PR")"
grep -q '"version":2' "$D/body" && check "version bumped" yes yes || check "version bumped" yes no
check "stale save rejected (409)" 409 "$(code -b "$D/user" -X PUT -H "$J" -d "{\"baseVersion\":1,\"data\":$M}" "$B/api/manuals/$PR")"
check "duplicate chapter ids rejected" 400 "$(code -b "$D/user" -X PUT -H "$J" -d '{"baseVersion":2,"data":{"title":"T","chapters":[{"id":"c1"},{"id":"c1"}]}}' "$B/api/manuals/$PR")"
check "changing ownership via body ignored" 200 "$(code -b "$D/user" -X PUT -H "$J" -d "{\"baseVersion\":2,\"data\":{\"title\":\"T3\",\"ownerId\":\"$UID2\",\"visibility\":\"SHARED\",\"chapters\":[{\"id\":\"c1\"}]}}" "$B/api/manuals/$PR")"
grep -q '"visibility":"PRIVATE"' "$D/body" && grep -q "\"ownerId\":\"$UID_\"" "$D/body" && check "still private, still A's" yes yes || check "still private, still A's" yes no
check "persisted: A reads it back" 200 "$(code -b "$D/user" "$B/api/manuals/$PR")"
grep -q '"T3"' "$D/body" && check "latest content stored" yes yes || check "latest content stored" yes no
check "A deletes own private" 200 "$(code -b "$D/user" -X DELETE "$B/api/manuals/$PR")"
check "deleted manual is gone" 404 "$(code -b "$D/user" "$B/api/manuals/$PR")"
check "signed-out manual list is 401" 401 "$(code "$B/api/manuals")"
CV=0; [ "$(code -b "$D/admin" "$B/api/manuals/cypress")" = 200 ] && CV=$(grep -oE '"version":[0-9]+' "$D/body" | head -1 | cut -d: -f2)
check "admin edits built-in (official)" 200 "$(code -b "$D/admin" -X PUT -H "$J" -d "{\"baseVersion\":$CV,\"data\":{\"tags\":[\"official\"]}}" "$B/api/manuals/cypress")"
check "learner sees official edit" 200 "$(code -b "$D/user" "$B/api/manuals/cypress")"
check "built-in manual itself not deletable by learner" 403 "$(code -b "$D/user" -X DELETE "$B/api/manuals/cypress")"
check "admin removes official edits" 200 "$(code -b "$D/admin" -X DELETE "$B/api/manuals/cypress")"
check "admin deletes shared manual" 200 "$(code -b "$D/admin" -X DELETE "$B/api/manuals/$SH")"
check "learner blocked from migration API" 403 "$(code -b "$D/user" "$B/api/admin/manuals/migrate")"
check "admin migration dry run" 200 "$(code -b "$D/admin" "$B/api/admin/manuals/migrate")"
check "old manual keys are read-only now" 410 "$(code -b "$D/user" -X PUT -H "$J" -d '{"key":"hearth_user_manuals_v1","value":"[]"}' "$B/api/manuals/content")"
check "reject user" 200 "$(code -b "$D/admin" -X PATCH -H "$J" -d "{\"id\":\"$UID_\",\"status\":\"REJECTED\"}" "$B/api/admin/users")"
check "rejected user cannot write" 401 "$(code -b "$D/user" -X POST -H "$J" -d '{"title":"x","body":"y"}' "$B/api/notes")"
code -b "$D/user" "$B/api/notes" >/dev/null; grep -q '"secret"' "$D/body" && check "rejected user cannot read own data" no yes || check "rejected user cannot read own data" no no

echo "== $pass passed, $fail failed"
