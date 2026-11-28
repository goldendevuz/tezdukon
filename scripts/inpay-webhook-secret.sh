#!/bin/sh
# inPAY webhook imzo sirini jonli kalit bilan olib, .env ga yozadi (qiymat ekranga chiqmaydi).
set -eu
cd "$(dirname "$0")/.."
python3 - <<'PY'
import json, re, urllib.request

env = open(".env").read()
key = re.search(r"^INPAY_API_KEY=(\S+)", env, re.M)
if not key or not key[1].startswith("sk_live_"):
    raise SystemExit("Avval .env ga INPAY_API_KEY=sk_live_... yozing")
req = urllib.request.Request(
    "https://inpay.uz/api/v2/webhooks/secret/",
    headers={"Authorization": f"Bearer {key[1]}", "User-Agent": "tezdukon"},
)
secret = json.load(urllib.request.urlopen(req, timeout=15))["data"]["secret"]
line = f"INPAY_WEBHOOK_SECRET={secret}"
env, n = re.subn(r"^INPAY_WEBHOOK_SECRET=.*$", lambda _: line, env, flags=re.M)
open(".env", "w").write(env if n else env.rstrip("\n") + "\n" + line + "\n")
print("Webhook siri .env ga yozildi")
PY
