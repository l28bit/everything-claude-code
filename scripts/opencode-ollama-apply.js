#!/usr/bin/env node
/**
 * Switch .opencode/opencode.json between Anthropic defaults and local Ollama.
 *
 * Usage:
 *   node scripts/opencode-ollama-apply.js apply [--model qwen2.5-coder:7b]
 *   node scripts/opencode-ollama-apply.js restore
 *
 * Env:
 *   ECC_OLLAMA_MODEL — Ollama tag (default qwen2.5-coder:7b)
 *   ECC_OLLAMA_BASE_URL — OpenAI-compatible base (default http://localhost:11434/v1)
 *   ECC_OPENCODE_REPO_ROOT — optional repo root (for tests)
 */

const fs = require("fs");
const path = require("path");

function getPaths(repoRoot) {
  const root = repoRoot || path.resolve(__dirname, "..");
  return {
    repoRoot: root,
    config: path.join(root, ".opencode", "opencode.json"),
    backup: path.join(root, ".opencode", "opencode.json.bak.ecc-anthropic"),
  };
}

function readJson(p) {
  return JSON.parse(fs.readFileSync(p, "utf8"));
}

function writeJson(p, obj) {
  fs.writeFileSync(p, `${JSON.stringify(obj, null, 2)}\n`, "utf8");
}

function ollamaProviderBlock(baseUrl, modelTag, displayName) {
  return {
    npm: "@ai-sdk/openai-compatible",
    name: displayName,
    options: { baseURL: baseUrl },
    models: {
      [modelTag]: { name: `${modelTag} (local)` },
    },
  };
}

function isModelFieldKey(key) {
  return key === "model" || key.endsWith("_model");
}

function replaceModelsDeep(obj, toModelId, fromPrefixes) {
  if (Array.isArray(obj)) {
    obj.forEach((item) => replaceModelsDeep(item, toModelId, fromPrefixes));
    return;
  }
  if (obj && typeof obj === "object") {
    for (const k of Object.keys(obj)) {
      if (isModelFieldKey(k) && typeof obj[k] === "string") {
        const v = obj[k];
        if (fromPrefixes.some((p) => v.startsWith(p))) {
          obj[k] = toModelId;
        }
      } else {
        replaceModelsDeep(obj[k], toModelId, fromPrefixes);
      }
    }
  }
}

function parseArgs(argv) {
  const args = argv.slice(2);
  const cmd = args[0];
  const rest = args.slice(1);
  let model = process.env.ECC_OLLAMA_MODEL || "qwen2.5-coder:7b";
  const base =
    process.env.ECC_OLLAMA_BASE_URL ||
    (process.env.OLLAMA_HOST
      ? `${process.env.OLLAMA_HOST.replace(/\/$/, "")}/v1`
      : "http://localhost:11434/v1");
  for (let i = 0; i < rest.length; i += 1) {
    if (rest[i] === "--model" && rest[i + 1]) {
      model = rest[i + 1];
      i += 1;
    } else if (rest[i] && !rest[i].startsWith("-") && i === 0) {
      model = rest[i];
    }
  }
  return { cmd, model, base };
}

function apply({ model, base, paths, silent }) {
  const { config: CONFIG_PATH, backup: BACKUP_PATH } = paths;
  if (!fs.existsSync(CONFIG_PATH)) {
    console.error(`Missing ${CONFIG_PATH}`);
    process.exit(1);
  }
  const fullOllamaId = `ollama/${model}`;

  const pristine = readJson(fs.existsSync(BACKUP_PATH) ? BACKUP_PATH : CONFIG_PATH);
  if (!fs.existsSync(BACKUP_PATH)) {
    writeJson(BACKUP_PATH, pristine);
    if (!silent) console.log(`Wrote backup: ${BACKUP_PATH}`);
  }

  const cfg = JSON.parse(JSON.stringify(pristine));
  cfg.provider = cfg.provider && typeof cfg.provider === "object" ? cfg.provider : {};
  cfg.provider.ollama = ollamaProviderBlock(base, model, "Ollama (local)");

  const fromPrefixes = ["anthropic/", "openai/"];
  replaceModelsDeep(cfg, fullOllamaId, fromPrefixes);

  writeJson(CONFIG_PATH, cfg);
  if (!silent) {
    console.log(`OpenCode config now uses Ollama model: ${fullOllamaId}`);
    console.log(`Ollama OpenAI base: ${base}`);
    console.log("Run: ollama pull " + model);
    console.log("Restore Anthropic defaults: node scripts/opencode-ollama-apply.js restore");
  }
}

function restore({ paths, silent }) {
  const { config: CONFIG_PATH, backup: BACKUP_PATH } = paths;
  if (!fs.existsSync(BACKUP_PATH)) {
    console.error(`No backup at ${BACKUP_PATH}. Nothing to restore.`);
    process.exit(1);
  }
  const original = readJson(BACKUP_PATH);
  writeJson(CONFIG_PATH, original);
  if (!silent) console.log(`Restored ${CONFIG_PATH} from backup.`);
}

function main() {
  const paths = getPaths(
    process.env.ECC_OPENCODE_REPO_ROOT
      ? path.resolve(process.env.ECC_OPENCODE_REPO_ROOT)
      : undefined,
  );
  const { cmd, model, base } = parseArgs(process.argv);
  if (cmd === "apply") {
    apply({ model, base, paths });
    return;
  }
  if (cmd === "restore") {
    restore({ paths });
    return;
  }
  console.error(`Usage: node scripts/opencode-ollama-apply.js apply|restore [--model <tag>]`);
  process.exit(1);
}

module.exports = {
  getPaths,
  apply,
  restore,
  replaceModelsDeep,
  parseArgs,
  isModelFieldKey,
  ollamaProviderBlock,
};

if (require.main === module) {
  main();
}
