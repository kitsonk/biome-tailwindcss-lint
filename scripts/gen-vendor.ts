// Copy tailwindcss runtime sources into src/vendor (Biome's plugin loader
// resolves relative paths only, so the lint-time code imports from there).
import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "node_modules", "tailwindcss");
const out = join(root, "src", "vendor", "tailwindcss");

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

const dist = await readdir(join(src, "dist"));
for (const name of dist) {
  if (name === "lib.mjs" || name === "lib.d.mts" || /^chunk-.*\.mjs$/.test(name)) {
    await cp(join(src, "dist", name), join(out, name));
  }
}
await cp(join(src, "LICENSE"), join(out, "LICENSE"));

const version = JSON.parse(await readFile(join(src, "package.json"), "utf8")).version;
await writeFile(
  join(out, "VENDOR.txt"),
  `Vendored from tailwindcss@${version} (see package.json). Re-run: pnpm gen:vendor\n`,
);
console.log(`vendored tailwindcss@${version}`);
