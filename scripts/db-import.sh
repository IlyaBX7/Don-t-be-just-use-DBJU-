#!/usr/bin/env bash
# Імпортує останнє вивантаження (backups/*.sql, див. npm run db:export) у віддалену базу MySQL.
# Використання:  npm run db:import -- "mysql://USER:PASSWORD@HOST:PORT/DBNAME"
# Клієнт MySQL запускається в Docker, тож встановлювати нічого не треба (Docker має бути запущений).
set -euo pipefail
cd "$(dirname "$0")/.."

URL="${1:-}"
if [[ ! "$URL" =~ ^mysql://([^:]+):([^@]+)@([^:/]+):([0-9]+)/([^?]+) ]]; then
  echo "Вкажіть адресу бази: npm run db:import -- \"mysql://USER:PASSWORD@HOST:PORT/DBNAME\"" >&2
  exit 1
fi
USER="${BASH_REMATCH[1]}"; PASS="${BASH_REMATCH[2]}"; HOST="${BASH_REMATCH[3]}"; PORT="${BASH_REMATCH[4]}"; DB="${BASH_REMATCH[5]}"

FILE="${DUMP_FILE:-$(ls -t backups/*.sql 2>/dev/null | head -1)}"
if [[ -z "$FILE" ]]; then
  echo "Немає файлу вивантаження. Спочатку: npm run db:export" >&2
  exit 1
fi

echo "Імпортую $FILE → $HOST:$PORT/$DB ..."
docker run --rm -i -e MYSQL_PWD="$PASS" mysql:9 mysql -h "$HOST" -P "$PORT" -u "$USER" "$DB" < "$FILE"
echo "Готово. Таблиці в базі:"
docker run --rm -e MYSQL_PWD="$PASS" mysql:9 mysql -h "$HOST" -P "$PORT" -u "$USER" "$DB" -N -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()"
