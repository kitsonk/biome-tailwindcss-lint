// Embed tailwindcss' stock theme CSS as a string literal (no @import chain).
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const css = await readFile(join(root, "node_modules", "tailwindcss", "index.css"), "utf8");
await writeFile(join(root, "src", "stockCss.gen.ts"), `export const STOCK_CSS = ${JSON.stringify(css)};\n`);
console.log(`wrote src/stockCss.gen.ts (${css.length} bytes)`);
