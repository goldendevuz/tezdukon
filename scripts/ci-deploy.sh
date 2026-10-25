#!/usr/bin/env bash
# CI deploy kalitining majburiy buyrug'i (authorized_keys: command="...ci-deploy.sh",restrict).
# GitHub Actions faqat commit SHA yubora oladi — boshqa buyruq bajarilmaydi.
set -euo pipefail

SHA="${SSH_ORIGINAL_COMMAND##* }"
if [[ ! "$SHA" =~ ^[0-9a-f]{40}$ ]]; then
  echo "rad etildi: commit SHA kutilgan" >&2
  exit 1
fi
exec "$(dirname "$0")/deploy.sh" "$SHA"
