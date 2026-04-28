#!/usr/bin/env bash
# Launch OpenCode from the ECC repo root (macOS/Linux).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [[ "${ECC_OPENCODE_OLLAMA:-}" == "1" ]]; then
  MODEL="${ECC_OLLAMA_MODEL:-qwen2.5-coder:7b}"
  if ! ECC_CHK_ROOT="$ROOT" node -e 'const fs=require("fs");const r=process.env.ECC_CHK_ROOT;const j=JSON.parse(fs.readFileSync(`${r}/.opencode/opencode.json`,"utf8"));process.exit(/^ollama\//.test(j.model||"")?0:1)'; then
    node "$ROOT/scripts/opencode-ollama-apply.js" apply --model "$MODEL"
  fi
fi

if ! command -v opencode >/dev/null 2>&1; then
  echo "OpenCode CLI not found. Install: npm install -g opencode-ai" >&2
  exit 1
fi

exec opencode "$@"
