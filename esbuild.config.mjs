import esbuild from "esbuild";
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(fileURLToPath(import.meta.url));
const BUILD = join(ROOT, "build");
const production = process.argv.includes("production");

rmSync(BUILD, { recursive: true, force: true });
mkdirSync(join(BUILD, "assets", "mili"), { recursive: true });

const common = {
  bundle: true,
  logLevel: "info",
  minify: production,
  sourcemap: false,
  treeShaking: true,
  target: "es2022",
  define: { "process.env.NODE_ENV": JSON.stringify(production ? "production" : "development") },
};

// Plugin entry point: Obsidian loads build/main.js as CommonJS.
await esbuild.build({
  ...common,
  entryPoints: [join(ROOT, "src", "main.ts")],
  outfile: join(BUILD, "main.js"),
  platform: "browser",
  format: "cjs",
  external: ["obsidian", "electron", "@codemirror/*", "@lezer/*", "@electron/*"],
});

// Worker entry point: bundled as a classic script and started from a Blob URL.
await esbuild.build({
  ...common,
  entryPoints: [join(ROOT, "src", "worker.ts")],
  outfile: join(BUILD, "assets", "mili", "worker.js"),
  platform: "browser",
  format: "iife",
});

// Static plugin files and bundled engine assets.
for (const file of ["manifest.json", "styles.css"]) {
  cpSync(join(ROOT, file), join(BUILD, file));
}

const engineDir = join(ROOT, "assets", "mili");
const required = [
  "mili.wasm",
  "yomi.gguf",
  "suqing.gguf",
  "linxi.gguf",
  "luchuan.gguf",
  "LICENSE-mili-tts.txt",
  "NOTICE-mili-tts.txt",
];
for (const file of required) {
  if (!existsSync(join(engineDir, file))) {
    throw new Error(`Missing assets/mili/${file}. Run "npm run fetch-assets" first.`);
  }
}
for (const file of readdirSync(engineDir)) {
  cpSync(join(engineDir, file), join(BUILD, "assets", "mili", file));
}

console.log(`Built plugin into ${BUILD}`);
