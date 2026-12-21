import { mkdir, copyFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const output = resolve(root, "dist");
const assets = [
  "index.html",
  "styles.css",
  "main.js",
  "curtain-call-logo.png",
  "Curtain_call_cinematic_3D_journey_4b168436.mp4",
];

await mkdir(output, { recursive: true });
for (const asset of assets) {
  await copyFile(resolve(root, asset), resolve(output, asset));
}
console.log("Built " + assets.length + " production assets to dist/");
