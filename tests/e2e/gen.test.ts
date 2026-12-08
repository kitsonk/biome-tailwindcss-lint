import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { REPO, runLint } from "../helpers/runBiome.ts";

function genEntry(
  dir: string,
  css = `@import "tailwindcss";\n@theme { --color-brand: red; }\n@source not inline("hidden-class");\n`,
): string {
  mkdirSync(join(dir, "node_modules/@kitsonk"), { recursive: true });
  symlinkSync(REPO, join(dir, "node_modules/@kitsonk/biome-tailwindcss-lint"), "dir");
  symlinkSync(join(REPO, "node_modules/tailwindcss"), join(dir, "node_modules/tailwindcss"), "dir");
  writeFileSync(join(dir, "app.css"), css);
  const gen = join(dir, "biome-tailwindcss-lint.gen.ts");
  execFileSync(process.execPath, [join(REPO, "cli/gen.ts"), "--css", join(dir, "app.css"), "--out", gen], {
    cwd: dir,
    encoding: "utf8",
    env: { ...process.env },
  });
  const body = readFileSync(gen, "utf8");
  expect(body).toContain(`from "./node_modules/@kitsonk/biome-tailwindcss-lint/mod.ts";`);
  return gen;
}

describe("gen e2e", () => {
  it("custom theme + blocklist project", () => {
    const dir = mkdtempSync(join(tmpdir(), "tw-gen-e2e-"));
    try {
      const gen = genEntry(dir);
      const themeOk = runLint(
        { "fixture.ts": "const css = `.x { color: theme(--color-brand); }`;\n" },
        { plugins: [gen] },
      );
      expect(themeOk.diagnostics).toEqual([]);
      expect(themeOk.exitCode).toBe(0);

      const themeBad = runLint(
        { "fixture.ts": "const css = `.x { color: theme(--color-nope); }`;\n" },
        { plugins: [gen] },
      );
      expect(themeBad.diagnostics.map((d) => d.message)).toEqual([
        "'--color-nope' does not exist in your theme. Did you mean '--color-white'?",
      ]);

      const blocked = runLint({ "fixture.tsx": 'const el = <div class="hidden-class" />;\n' }, { plugins: [gen] });
      expect(blocked.diagnostics.map((d) => d.message)).toEqual([
        'The class "hidden-class" will not be generated as it has been blocklisted',
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 120_000); // 120s: gen CLI + lint invocations in Boa

  it("generated entry loads when project CSS uses @plugin with options", () => {
    const dir = mkdtempSync(join(tmpdir(), "tw-gen-e2e-"));
    try {
      const gen = genEntry(
        dir,
        `@import "tailwindcss";\n@plugin "daisyui" { themes: light --default, dark --prefersdark; }\n@theme { --color-brand: red; }\n@source not inline("hidden-class");\n`,
      );
      const themeOk = runLint(
        { "fixture.ts": "const css = `.x { color: theme(--color-brand); }`;\n" },
        { plugins: [gen] },
      );
      expect(themeOk.diagnostics).toEqual([]);
      expect(themeOk.exitCode).toBe(0);

      const themeBad = runLint(
        { "fixture.ts": "const css = `.x { color: theme(--color-nope); }`;\n" },
        { plugins: [gen] },
      );
      expect(themeBad.diagnostics.map((d) => d.message)).toEqual([
        "'--color-nope' does not exist in your theme. Did you mean '--color-white'?",
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 120_000);

  it("generated entry loads when project CSS @applies a plugin utility", () => {
    const dir = mkdtempSync(join(tmpdir(), "tw-gen-e2e-"));
    try {
      const gen = genEntry(
        dir,
        '@import "tailwindcss";\n@plugin "daisyui" { themes: light --default, dark --prefersdark; }\n@theme { --color-brand: red; }\n@layer base { body { @apply text-base-content/70; } }\n',
      );
      const themeOk = runLint(
        { "fixture.ts": "const css = `.x { color: theme(--color-brand); }`;\n" },
        { plugins: [gen] },
      );
      expect(themeOk.diagnostics).toEqual([]);
      expect(themeOk.exitCode).toBe(0);

      const themeBad = runLint(
        { "fixture.ts": "const css = `.x { color: theme(--color-nope); }`;\n" },
        { plugins: [gen] },
      );
      expect(themeBad.diagnostics.map((d) => d.message)).toEqual([
        "'--color-nope' does not exist in your theme. Did you mean '--color-white'?",
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 120_000);

  it("hand-written entry with unstripped @plugin loads in Boa", () => {
    const dir = mkdtempSync(join(tmpdir(), "tw-gen-e2e-"));
    try {
      mkdirSync(join(dir, "node_modules/@kitsonk"), { recursive: true });
      symlinkSync(REPO, join(dir, "node_modules/@kitsonk/biome-tailwindcss-lint"), "dir");
      symlinkSync(join(REPO, "node_modules/tailwindcss"), join(dir, "node_modules/tailwindcss"), "dir");
      writeFileSync(
        join(dir, "custom.ts"),
        [
          'import { createRules, loadDesignSystemFromCss } from "./node_modules/@kitsonk/biome-tailwindcss-lint/mod.ts";',
          'const CSS = "@plugin \\"daisyui\\" { themes: light --default; }\\n@theme { --color-brand: red; }";',
          'const rules = createRules(await loadDesignSystemFromCss(CSS, "test"));',
          "export const cssConflict = rules.cssConflict;",
          "export const deprecatedAtRule = rules.deprecatedAtRule;",
          "export const invalidConfigPath = rules.invalidConfigPath;",
          "export const invalidScreen = rules.invalidScreen;",
          "export const invalidSourceDirective = rules.invalidSourceDirective;",
          "export const invalidTailwindDirective = rules.invalidTailwindDirective;",
          "export const suggestCanonicalClasses = rules.suggestCanonicalClasses;",
          "export const usedBlocklistedClass = rules.usedBlocklistedClass;",
          "",
        ].join("\n"),
      );
      const themeBad = runLint(
        { "fixture.ts": "const css = `.x { color: theme(--color-nope); }`;\n" },
        { plugins: [join(dir, "custom.ts")] },
      );
      expect(themeBad.diagnostics.map((d) => d.message)).toEqual([
        "'--color-nope' does not exist in your theme. Did you mean '--color-brand'?",
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 120_000);
});
