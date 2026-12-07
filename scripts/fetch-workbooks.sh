#!/bin/sh
# Download the four client Google Sheets as .xlsx. The sheet IDs are not in this public
# repo: set WORKBOOK_LDPE, WORKBOOK_MIXED, WORKBOOK_RAFFIA, WORKBOOK_GRADELIST (e.g. in
# .env.local, then `set -a; . ./.env.local; set +a`). IDs are in the delivery brief's links.
set -eu
out="${1:-.data/workbooks}"
mkdir -p "$out"
for pair in "ldpe:${WORKBOOK_LDPE:?}" "mixed:${WORKBOOK_MIXED:?}" "raffia:${WORKBOOK_RAFFIA:?}" "gradelist:${WORKBOOK_GRADELIST:?}"; do
  name=${pair%%:*}; id=${pair#*:}
  curl -sfL -o "$out/$name.xlsx" "https://docs.google.com/spreadsheets/d/$id/export?format=xlsx"
  echo "$out/$name.xlsx"
done
