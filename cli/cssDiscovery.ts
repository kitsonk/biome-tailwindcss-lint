// Project CSS discovery + @import resolution for the gen CLI (Node side).

import { lstat, readdir, readFile, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, isAbsolute, join, relative } from "node:path";

/** Env var: absolute or cwd-relative path to the Tailwind CSS entry file. */
export const CSS_ENV = "BIOME_TAILWINDCSS_LINT_CSS";

const HAS_TW_IMPORT = /@import\s+['"]tailwindcss(?:\/[^'"]*)?['"]/;

const CANDIDATE_PATHS = [
  "app.css",
  "styles.css",
  "main.css",
  "index.css",
  "src/app.css",
  "src/styles.css",
  "src/index.css",
  "src/input.css",
  "static/styles.css",
  "client/styles.css",
  "assets/styles.css",
];

const SKIP_DIR_NAMES = new Set(["node_modules", ".git", "dist", "build", "vendor", "coverage", "target"]);

/**
 * Inline `@import` chains starting from a CSS file: returns fully resolved text.
 * `tailwindcss/...` specifiers resolve against the installed package; relative
 * imports against the importing file's directory.
 */
export async function loadStylesheetText(target: string): Promise<string> {
  const require = createRequire(import.meta.url);
  const seen = new Set<string>();

  async function inline(id: string, base: string): Promise<string> {
    let file: string;
    if (id === "tailwindcss" || id.startsWith("tailwindcss/")) {
      const sub = id === "tailwindcss" ? "index.css" : id.slice("tailwindcss/".length);
      const rel = sub.endsWith(".css") ? sub : `${sub}.css`;
      file = require.resolve(`tailwindcss/${rel}`);
    } else {
      file = isAbsolute(id) ? id : join(base, id);
      if (!isAbsolute(id) && !id.startsWith(".")) {
        file = (await resolveBareCssSpecifier(id, base)) ?? file;
      }
    }
    if (seen.has(file)) return "";
    seen.add(file);
    let content: string;
    try {
      content = await readFile(file, "utf8");
    } catch {
      throw new Error(`Cannot read @import target: ${id} (resolved to ${file})`);
    }
    const dir = dirname(file);
    const re = /@import\s+(?:url\(\s*)?(['"])([^'"]+)\1\s*\)?[^;]*;/g;
    let out = "";
    let last = 0;
    for (const m of content.matchAll(re)) {
      out += content.slice(last, m.index);
      out += await inline(m[2] ?? "", dir);
      last = (m.index ?? 0) + m[0].length;
    }
    out += content.slice(last);
    return out;
  }

  return inline(target, process.cwd());
}

/** Resolve a bare @import id against node_modules from `base`; null when not found. */
async function resolveBareCssSpecifier(id: string, base: string): Promise<string | null> {
  const require = createRequire(join(base, "noop.js"));
  const candidates = id.endsWith(".css") ? [id] : [id, `${id}.css`];
  for (const candidate of candidates) {
    try {
      const p = require.resolve(candidate);
      if (p.endsWith(".css")) return p;
    } catch {
      /* exports map hid it or no such package; try the walk */
    }
  }
  for (let dir = base; ; dir = dirname(dir)) {
    for (const candidate of candidates) {
      const p = join(dir, "node_modules", candidate);
      try {
        if ((await stat(p)).isFile()) return p;
      } catch {
        /* keep walking */
      }
    }
    const parent = dirname(dir);
    if (parent === dir) break;
  }
  return null;
}

async function isTailwindCssFile(path: string): Promise<boolean> {
  try {
    return HAS_TW_IMPORT.test(await readFile(path, "utf8"));
  } catch {
    return false;
  }
}

/**
 * Find a project Tailwind CSS entry under `cwd`.
 * Order: env override → well-known paths → shallow walk.
 */
export async function discoverProjectCssPath(cwd: string): Promise<string | null> {
  const envPath = process.env[CSS_ENV];
  if (envPath) {
    const resolved = isAbsolute(envPath) ? envPath : join(cwd, envPath);
    try {
      const st = await stat(resolved);
      if (st.isFile()) return resolved;
    } catch {
      // ignore invalid env
    }
  }

  for (const rel of CANDIDATE_PATHS) {
    const path = join(cwd, rel);
    if (await isTailwindCssFile(path)) return path;
  }

  async function walk(dir: string, depth: number): Promise<string | null> {
    if (depth > 3) return null;
    let names: string[];
    try {
      names = (await readdir(dir, { withFileTypes: true }))
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((e) => e.name);
    } catch {
      return null;
    }
    for (const name of names) {
      if (name.startsWith(".")) continue;
      const path = join(dir, name);
      // lstat (no symlink following) for the skip check: recursing into
      // symlinked dirs can escape the project tree or loop forever on
      // circular links. Symlinked files are still discoverable.
      const lst = await lstat(path).catch(() => null);
      if (lst?.isSymbolicLink() && (await stat(path).catch(() => null))?.isDirectory()) continue;
      const st = await stat(path).catch(() => null);
      if (st?.isDirectory()) {
        if (SKIP_DIR_NAMES.has(name)) continue;
        if (relative(cwd, path).startsWith("..")) continue;
        const found = await walk(path, depth + 1);
        if (found) return found;
      } else if (st?.isFile() && name.endsWith(".css")) {
        if (await isTailwindCssFile(path)) return path;
      }
    }
    return null;
  }

  return await walk(cwd, 0);
}
