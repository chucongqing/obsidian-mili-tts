// Installs the built plugin into an Obsidian vault and enables it in community-plugins.json.
// Usage: node scripts/install.mjs [vaultPath]   (default: ../my-notes relative to this repo)
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PLUGIN_ID = "mili-tts-reader";
const vault = resolve(process.argv[2] ?? join(ROOT, "..", "my-notes"));
const obsidianDir = join(vault, ".obsidian");
const buildDir = join(ROOT, "build");
const pluginsDir = join(obsidianDir, "plugins");
const targetDir = join(pluginsDir, PLUGIN_ID);

if (!existsSync(vault) || !existsSync(obsidianDir)) {
  throw new Error(`Not an Obsidian vault: ${vault}`);
}
if (!existsSync(join(buildDir, "main.js")) || !existsSync(join(buildDir, "assets", "mili", "worker.js"))) {
  throw new Error("build/ is missing; run \"npm run build\" first.");
}

// 1. Copy the self-contained plugin folder.
rmSync(targetDir, { recursive: true, force: true });
mkdirSync(pluginsDir, { recursive: true });
cpSync(buildDir, targetDir, { recursive: true });
console.log(`Installed plugin files -> ${targetDir}`);

// 2. Enable the plugin without touching any other entry in community-plugins.json.
const communityPath = join(obsidianDir, "community-plugins.json");
let enabled = [];
if (existsSync(communityPath)) {
  const raw = readFileSync(communityPath, "utf8");
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) enabled = parsed.filter((item) => typeof item === "string");
  } catch {
    throw new Error(`Could not parse ${communityPath}; leaving it unchanged.`);
  }
}
if (!enabled.includes(PLUGIN_ID)) {
  enabled.push(PLUGIN_ID);
  writeFileSync(communityPath, JSON.stringify(enabled, null, 2) + "\n", "utf8");
  console.log(`Enabled "${PLUGIN_ID}" in community-plugins.json`);
} else {
  console.log(`"${PLUGIN_ID}" is already enabled in community-plugins.json`);
}

const totalBytes = ["mili.wasm", "yomi.gguf", "suqing.gguf", "linxi.gguf", "luchuan.gguf"].reduce((sum, name) => {
  const path = join(targetDir, "assets", "mili", name);
  return sum + (existsSync(path) ? readFileSync(path).length : 0);
}, 0);
console.log(`Engine assets: ${(totalBytes / 1024 / 1024).toFixed(1)} MiB across 5 files`);
console.log("If Obsidian is already open and the plugin does not appear, reload Obsidian or enable it in Settings -> Community plugins.");
