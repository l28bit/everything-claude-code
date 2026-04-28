const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const {
  getPaths,
  apply,
  restore,
  replaceModelsDeep,
  parseArgs,
  isModelFieldKey,
  ollamaProviderBlock,
} = require("../../scripts/opencode-ollama-apply.js");

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "ecc-opencode-ollama-"));
}

function writeFixture(root) {
  const dir = path.join(root, ".opencode");
  fs.mkdirSync(dir, { recursive: true });
  const cfg = {
    $schema: "https://opencode.ai/config.json",
    model: "anthropic/claude-sonnet-4-5",
    small_model: "anthropic/claude-haiku-4-5",
    agent: {
      build: { model: "anthropic/claude-sonnet-4-5" },
    },
  };
  fs.writeFileSync(path.join(dir, "opencode.json"), JSON.stringify(cfg, null, 2), "utf8");
}

function testReplaceModelsDeep() {
  const o = {
    model: "anthropic/claude-sonnet-4-5",
    small_model: "anthropic/claude-haiku-4-5",
    nested: { model: "openai/gpt-4" },
  };
  replaceModelsDeep(o, "ollama/qwen2.5-coder:7b", ["anthropic/", "openai/"]);
  assert.strictEqual(o.model, "ollama/qwen2.5-coder:7b");
  assert.strictEqual(o.small_model, "ollama/qwen2.5-coder:7b");
  assert.strictEqual(o.nested.model, "ollama/qwen2.5-coder:7b");
}

function testIsModelFieldKey() {
  assert.strictEqual(isModelFieldKey("model"), true);
  assert.strictEqual(isModelFieldKey("small_model"), true);
  assert.strictEqual(isModelFieldKey("reasoning_model"), true);
  assert.strictEqual(isModelFieldKey("models"), false);
  assert.strictEqual(isModelFieldKey("provider"), false);
}

function testParseArgs() {
  const positional = parseArgs(["node", "script", "apply", "codellama:7b"]);
  assert.strictEqual(positional.cmd, "apply");
  assert.strictEqual(positional.model, "codellama:7b");

  const flag = parseArgs([
    "node",
    "script",
    "apply",
    "--model",
    "codellama:7b",
  ]);
  assert.strictEqual(flag.cmd, "apply");
  assert.strictEqual(flag.model, "codellama:7b");

  const restore = parseArgs(["node", "script", "restore"]);
  assert.strictEqual(restore.cmd, "restore");
  assert.strictEqual(restore.model, "qwen2.5-coder:7b");
}

function testOllamaProviderBlock() {
  const b = ollamaProviderBlock("http://localhost:11434/v1", "m1", "Local");
  assert.strictEqual(b.npm, "@ai-sdk/openai-compatible");
  assert.strictEqual(b.models.m1.name, "m1 (local)");
}

function testApplyRestoreRoundTrip() {
  const root = tmpDir();
  writeFixture(root);
  const paths = getPaths(root);

  apply({
    model: "qwen2.5-coder:7b",
    base: "http://localhost:11434/v1",
    paths,
    silent: true,
  });
  const after = JSON.parse(fs.readFileSync(paths.config, "utf8"));
  assert.strictEqual(after.model, "ollama/qwen2.5-coder:7b");
  assert.strictEqual(after.small_model, "ollama/qwen2.5-coder:7b");
  assert.strictEqual(after.agent.build.model, "ollama/qwen2.5-coder:7b");
  assert.ok(after.provider && after.provider.ollama);

  restore({ paths, silent: true });
  const back = JSON.parse(fs.readFileSync(paths.config, "utf8"));
  assert.strictEqual(back.model, "anthropic/claude-sonnet-4-5");
  assert.strictEqual(back.agent.build.model, "anthropic/claude-sonnet-4-5");

  fs.rmSync(root, { recursive: true, force: true });
}

function testApplyIdempotentUsesBackup() {
  const root = tmpDir();
  writeFixture(root);
  const paths = getPaths(root);

  apply({ model: "model-a", base: "http://localhost:11434/v1", paths, silent: true });
  apply({ model: "model-b", base: "http://localhost:11434/v1", paths, silent: true });
  const cfg = JSON.parse(fs.readFileSync(paths.config, "utf8"));
  assert.strictEqual(cfg.model, "ollama/model-b");

  fs.rmSync(root, { recursive: true, force: true });
}

testReplaceModelsDeep();
testIsModelFieldKey();
testParseArgs();
testOllamaProviderBlock();
testApplyRestoreRoundTrip();
testApplyIdempotentUsesBackup();
console.log("opencode-ollama-apply tests: OK");
