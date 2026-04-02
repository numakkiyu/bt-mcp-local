#!/bin/bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
RELEASES_DIR="${ROOT_DIR}/releases"
PACK_DIR="${ROOT_DIR}/.pack"
VERSION="$(node -e "const fs=require('fs');const pkg=JSON.parse(fs.readFileSync(process.argv[1],'utf8'));process.stdout.write(pkg.version);" "${ROOT_DIR}/package.json")"

SERVER_NAME="bt-mcp-local-server-v${VERSION}"
ASSETS_NAME="bt-mcp-client-assets-v${VERSION}"

rm -rf "${PACK_DIR}"
mkdir -p "${PACK_DIR}" "${RELEASES_DIR}"

npm --prefix "${ROOT_DIR}" run build >/dev/null

SERVER_STAGE="${PACK_DIR}/${SERVER_NAME}"
ASSETS_STAGE="${PACK_DIR}/${ASSETS_NAME}"

mkdir -p "${SERVER_STAGE}/dist" "${SERVER_STAGE}/DOCS"
mkdir -p "${ASSETS_STAGE}/claude/.claude/agents" "${ASSETS_STAGE}/cursor/.cursor/rules" "${ASSETS_STAGE}/codex" "${ASSETS_STAGE}/DOCS"

cp -R "${ROOT_DIR}/dist/." "${SERVER_STAGE}/dist/"
cp "${ROOT_DIR}/.env.example" "${SERVER_STAGE}/.env.example"
cp "${ROOT_DIR}/README.md" "${SERVER_STAGE}/README.md"
cp -R "${ROOT_DIR}/DOCS/." "${SERVER_STAGE}/DOCS/"

node -e "const fs=require('fs');const src=JSON.parse(fs.readFileSync(process.argv[1],'utf8'));const out={name:src.name,version:src.version,type:'module',private:true,description:src.description,engines:src.engines,scripts:{start:'node dist/index.js'}};fs.writeFileSync(process.argv[2], JSON.stringify(out,null,2)+'\n');" \
  "${ROOT_DIR}/package.json" \
  "${SERVER_STAGE}/package.json"

cp "${ROOT_DIR}/templates/claude/.mcp.json" "${ASSETS_STAGE}/claude/.mcp.json"
cp "${ROOT_DIR}/templates/claude/CLAUDE.md" "${ASSETS_STAGE}/claude/CLAUDE.md"
cp "${ROOT_DIR}/templates/claude/.claude/agents/"*.md "${ASSETS_STAGE}/claude/.claude/agents/"
cp "${ROOT_DIR}/templates/cursor/.cursor/mcp.json" "${ASSETS_STAGE}/cursor/.cursor/mcp.json"
cp "${ROOT_DIR}/templates/cursor/.cursor/rules/"*.mdc "${ASSETS_STAGE}/cursor/.cursor/rules/"
cp "${ROOT_DIR}/templates/codex/AGENTS.md" "${ASSETS_STAGE}/codex/AGENTS.md"
cp "${ROOT_DIR}/.env.example" "${ASSETS_STAGE}/.env.example"
cp -R "${ROOT_DIR}/DOCS/." "${ASSETS_STAGE}/DOCS/"

rm -f "${RELEASES_DIR}/${SERVER_NAME}.zip" "${RELEASES_DIR}/${ASSETS_NAME}.zip" "${RELEASES_DIR}/SHA256SUMS.txt"

(cd "${PACK_DIR}" && zip -qr "${RELEASES_DIR}/${SERVER_NAME}.zip" "${SERVER_NAME}")
(cd "${PACK_DIR}" && zip -qr "${RELEASES_DIR}/${ASSETS_NAME}.zip" "${ASSETS_NAME}")

(
  cd "${RELEASES_DIR}"
  shasum -a 256 "${SERVER_NAME}.zip" "${ASSETS_NAME}.zip" > SHA256SUMS.txt
)

echo "已生成:"
echo "  ${RELEASES_DIR}/${SERVER_NAME}.zip"
echo "  ${RELEASES_DIR}/${ASSETS_NAME}.zip"
echo "  ${RELEASES_DIR}/SHA256SUMS.txt"
