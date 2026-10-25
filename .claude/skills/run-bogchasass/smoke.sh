#!/usr/bin/env bash
# BogchaSASS — API smoke driver.
# Dockerlashtirilgan Django+DRF backend va React (nginx) frontend'ni
# ishga tushirilgan holatда tekshiradi. Butun stack `docker compose` orqali
# http://localhost da ochiladi (nginx 80-port).
#
# Foydalanish:
#   .claude/skills/run-bogchasass/smoke.sh            # tekshirish (stack ishlab turgan bo'lsa)
#   .claude/skills/run-bogchasass/smoke.sh --up       # avval `docker compose up -d --build` qiladi
#
# Standart owner: OWNER_PHONE / OWNER_PASSWORD (.env yoki quyidagi standart).
set -u

BASE="${BASE_URL:-http://localhost}"
PHONE="${OWNER_PHONE:-+998901234567}"
PASS="${OWNER_PASSWORD:-admin123456}"
FAIL=0

say() { printf '%s\n' "$*"; }
check() { # check <label> <actual_http> <expected_http>
  if [ "$2" = "$3" ]; then printf '  ✓ %-42s %s\n' "$1" "$2"
  else printf '  ✗ %-42s %s (kutilgan %s)\n' "$1" "$2" "$3"; FAIL=1; fi
}
code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }

if [ "${1:-}" = "--up" ]; then
  say "== docker compose up -d (--build) =="
  docker compose up -d --build || { say "compose up muvaffaqiyatsiz"; exit 1; }
  say "backend health kutilmoqda..."
  for i in $(seq 1 40); do
    [ "$(code "$BASE/api/health/")" = "200" ] && break; sleep 3
  done
fi

say "== 1. Infratuzilma =="
check "GET /api/health/ (backend)"   "$(code "$BASE/api/health/")" 200
check "GET / (frontend SPA)"          "$(code "$BASE/")" 200

say "== 2. Autentifikatsiya =="
LOGIN=$(curl -s -X POST "$BASE/api/auth/login/" -H 'Content-Type: application/json' \
  -d "{\"phone\":\"$PHONE\",\"password\":\"$PASS\"}")
AT=$(printf '%s' "$LOGIN" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("access",""))' 2>/dev/null)
if [ -n "$AT" ]; then say "  ✓ login → access token olindi"
else say "  ✗ login muvaffaqiyatsiz: $LOGIN"; FAIL=1; fi
H="Authorization: Bearer $AT"

say "== 3. Modul endpointlari (owner scope) =="
# PR'lar odatda shu domen API'lariga tegadi — har biri 200 bo'lishi kerak.
for ep in \
  "/api/students/?page_size=1" \
  "/api/branches/" \
  "/api/groups/?page_size=1" \
  "/api/payments/?page_size=1" \
  "/api/billing/invoices/" \
  "/api/billing/invoices/aging/" \
  "/api/leads/funnel/" \
  "/api/daily-reports/" \
  "/api/medical/profiles/" \
  "/api/meals/menus/" \
  "/api/documents/" \
  "/api/reports/catalog/" \
  "/api/ai/status/" \
  "/api/organizations/current/" \
  "/api/payroll/staff-attendance/" \
  "/api/scheduling/rooms/" \
  "/api/integrations/status/" ; do
  check "GET $ep" "$(code "$BASE$ep" -H "$H")" 200
done

say ""
if [ "$FAIL" = "0" ]; then say "HAMMASI O'TDI ✓"; exit 0
else say "BA'ZI TEKSHIRUVLAR YIQILDI ✗"; exit 1; fi