#!/bin/sh
# inPAY jonli kalitini yashirin so'rab, webhook imzo sirini olib, ikkalasini .env ga yozadi.
# Qiymatlar ekranga chiqmaydi va shell tarixiga tushmaydi.
set -eu
cd "$(dirname "$0")/.."
python3 - <<'PY'
import getpass, json, re, urllib.request

env = open(".env").read()


def put(name, value):
    global env
    line = f"{name}={value}"
    env, n = re.subn(rf"^{name}=.*$", lambda _: line, env, flags=re.M)
    if not n:
        env = env.rstrip("\n") + "\n" + line + "\n"


key = getpass.getpass("inPAY sk_live_ kalitini qo'ying (ko'rinmaydi) va Enter: ").strip()
if not re.fullmatch(r"sk_live_[A-Za-z0-9]{16,}", key):
    raise SystemExit("Bu sk_live_ kaliti emas, hech narsa o'zgarmadi")
req = urllib.request.Request(
    "https://inpay.uz/api/v2/webhooks/secret/",
    headers={"Authorization": f"Bearer {key}", "User-Agent": "tezdukon"},
)
try:
    secret = json.load(urllib.request.urlopen(req, timeout=15))["data"]["secret"]
except Exception as e:
    raise SystemExit(f"inPAY kalitni qabul qilmadi ({e}), hech narsa o'zgarmadi") from None
put("INPAY_API_KEY", key)
put("INPAY_WEBHOOK_SECRET", secret)
open(".env", "w").write(env)
print("Kalit va webhook siri .env ga yozildi")
PY
