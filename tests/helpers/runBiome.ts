import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
export const MANIFEST = join(REPO, "biome-manifest.json");
const BIOME = join(REPO, "node_modules/.bin/biome");

export type Diagnostic = { file: string; line: number; col: number; message: string };

export type LintResult = {
  diagnostics: Diagnostic[];
  output: string;
  exitCode: number;
  dir: string;
  read: (name: string) => string;
};

export function parseDiagnostics(output: string): Diagnostic[] {
  const diags: Diagnostic[] = [];
  const re = /^(.+?):(\d+):(\d+) plugin[^\n]*\n\n\s+× (.+)$/gm;
  for (const m of output.matchAll(re)) {
    diags.push({ file: m[1] ?? "", line: Number(m[2] ?? 0), col: Number(m[3] ?? 0), message: m[4] ?? "" });
  }
  return diags;
}

export type RunLintOptions = {
  /** `plugins` entries for biome.jsonc. Defaults to the repo manifest. */
  plugins?: string[];
  extraArgs?: string[];
  /** Symlink `@kitsonk/biome-tailwindcss-lint` → repo root in the tmp project. */
  symlinkPackage?: boolean;
  env?: Record<string, string>;
};

/** Run `biome lint --only=plugin` over `files` in a fresh temp project. */
export function runLint(files: Record<string, string>, opts: RunLintOptions = {}): LintResult {
  const dir = mkdtempSync(join(tmpdir(), "biome-tw-lint-"));
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(join(dir, name), content);
  }
  if (opts.symlinkPackage) {
    mkdirSync(join(dir, "node_modules/@kitsonk"), { recursive: true });
    symlinkSync(REPO, join(dir, "node_modules/@kitsonk/biome-tailwindcss-lint"), "dir");
  }
  const plugins = opts.plugins ?? [MANIFEST];
  writeFileSync(join(dir, "biome.jsonc"), JSON.stringify({ plugins }));
  let output = "";
  let exitCode = 0;
  try {
    output = execFileSync(BIOME, ["lint", "--only=plugin", ...(opts.extraArgs ?? []), ...Object.keys(files)], {
      cwd: dir,
      encoding: "utf8",
      env: { ...process.env, ...opts.env },
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (e) {
    const err = e as { stdout?: string; stderr?: string; status?: number };
    output = `${err.stdout ?? ""}${err.stderr ?? ""}`;
    exitCode = err.status ?? 1;
  }
  return {
    diagnostics: parseDiagnostics(output),
    output,
    exitCode,
    dir,
    read: (name: string) => readFileSync(join(dir, name), "utf8"),
  };
}

/** Run with `--write` (safe fixes) or `--write --unsafe`; returns rewritten file contents. */
export function runLintFixed(
  files: Record<string, string>,
  opts: RunLintOptions & { unsafe?: boolean } = {},
): Record<string, string> {
  const result = runLint(files, {
    ...opts,
    extraArgs: [...(opts.extraArgs ?? []), ...(opts.unsafe ? ["--write", "--unsafe"] : ["--write"])],
  });
  const readBack: Record<string, string> = {};
  for (const name of Object.keys(files)) readBack[name] = result.read(name);
  return readBack;
}
