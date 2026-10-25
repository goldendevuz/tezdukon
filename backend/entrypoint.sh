#!/bin/sh
set -e

echo "==> Starting Bogcha CRM..."

# Wait for DB is handled by wait_for_db management command in docker-compose
# But as a safety net:
echo "==> Running: $@"
exec "$@"
