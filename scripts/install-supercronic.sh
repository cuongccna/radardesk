#!/usr/bin/env bash
set -euo pipefail

VERSION="v0.2.45"
EXPECTED_SHA256="bb6da5af8d5547c9a5cbb4cf58d9f5541f0433df2188bfe4f1a54b04ad253db6"
TARGET="${SUPERCRONIC_BIN:-/tmp/radardesk-supercronic-${VERSION}}"
TMP_FILE="${TARGET}.download"
URL="https://github.com/aptible/supercronic/releases/download/${VERSION}/supercronic-linux-amd64"

if [[ "$(uname -m)" != "x86_64" ]]; then
  echo "This installer pins the linux-amd64 Supercronic artifact only." >&2
  exit 1
fi

mkdir -p "$(dirname "${TARGET}")"
curl --fail --location --silent --show-error "${URL}" --output "${TMP_FILE}"
echo "${EXPECTED_SHA256}  ${TMP_FILE}" | sha256sum --check --status
install -m 0755 "${TMP_FILE}" "${TARGET}"
rm -f "${TMP_FILE}"

echo "Installed verified Supercronic ${VERSION} at ${TARGET}."
