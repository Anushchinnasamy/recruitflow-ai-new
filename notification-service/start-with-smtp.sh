#!/usr/bin/env bash
# Loads real SMTP credentials from smtp.env.local (gitignored - see that file for setup
# instructions) before starting the service, so MAIL_USERNAME/MAIL_PASSWORD are real
# instead of the empty defaults in config-repo/notification-service.yml (which is why
# candidate emails were failing with "Authentication failed" / no password specified).
#
# Reads line-by-line rather than `source`-ing the file: Gmail app passwords are shown
# with spaces for readability (the real secret has none), and a plain `source` on an
# unquoted KEY=value with spaces treats the rest as a command - broke on first use with
# e.g. "word3: command not found" for a password like "word1 word2 word3 word4".
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

if [ ! -f smtp.env.local ] || ! grep -q "MAIL_PASSWORD=.\+" smtp.env.local; then
  echo "smtp.env.local is missing or MAIL_PASSWORD is still blank - fill in real credentials first." >&2
  exit 1
fi

while IFS='=' read -r key value; do
  [[ -z "$key" || "$key" == \#* ]] && continue
  if [ "$key" = "MAIL_PASSWORD" ]; then
    value="${value// /}"
  fi
  export "$key=$value"
done < smtp.env.local

exec mvn spring-boot:run
