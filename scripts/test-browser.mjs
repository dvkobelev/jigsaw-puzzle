import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const vite = fileURLToPath(
  new URL("../node_modules/vite/bin/vite.js", import.meta.url),
);
const root = fileURLToPath(new URL("../", import.meta.url));
const children = [];
function start(args) {
  const child = spawn(process.execPath, args, { cwd: root, stdio: "inherit" });
  children.push(child);
  return child;
}
async function ready(server, port) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null || server.signalCode !== null)
      throw new Error(`Vite on port ${port} exited before startup`);
    try {
      if ((await fetch(`http://127.0.0.1:${port}/jigsaw-puzzle/`)).ok) return;
    } catch {}
    await delay(100);
  }
  throw new Error(`Vite on port ${port} did not start`);
}
try {
  const dev = start([
    vite,
    "--host",
    "127.0.0.1",
    "--port",
    "5173",
    "--strictPort",
  ]);
  const preview = start([
    vite,
    "preview",
    "--host",
    "127.0.0.1",
    "--port",
    "4173",
    "--strictPort",
  ]);
  await Promise.all([ready(dev, 5173), ready(preview, 4173)]);
  const tests = start([
    "--test",
    "--test-concurrency=1",
    "src/**/*.browser.mjs",
  ]);
  process.exitCode = await new Promise((resolve, reject) => {
    tests.once("error", reject);
    tests.once("exit", (code) => resolve(code ?? 1));
  });
} finally {
  for (const child of children) child.kill();
}
