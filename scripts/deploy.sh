#!/usr/bin/env bash
# Serverda ishga tushiriladi (CD workflow SSH orqali chaqiradi):
#   /root/projects/tezdukon/scripts/deploy.sh <git-sha>
# main'ning berilgan commit'iga o'tadi, image'larni qayta yig'adi va konteynerlarni yangilaydi.
set -euo pipefail

cd "$(dirname "$0")/.."
SHA="${1:-origin/main}"

git fetch --quiet origin main
git reset --quiet --hard "$SHA"

docker compose up -d --build --remove-orphans
docker image prune -f >/dev/null

# Backend sog'ligini kutamiz (migratsiyalar start'da qo'llanadi)
for _ in $(seq 1 30); do
  if [ "$(docker inspect -f '{{.State.Health.Status}}' tezdukon-backend-1 2>/dev/null)" = "healthy" ]; then
    echo "deploy ok: $(git rev-parse --short HEAD)"
    exit 0
  fi
  sleep 3
done

echo "backend healthy bo'lmadi" >&2
docker compose logs --tail 80 backend >&2
exit 1
