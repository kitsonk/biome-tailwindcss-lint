import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { REPO, runLint } from "../helpers/runBiome.ts";

function genEntry(dir: string): string {
  mkdirSync(join(dir, "node_modules/@kitsonk"), { recursive: true });
  symlinkSync(REPO, join(dir, "node_modules/@kitsonk/biome-tailwindcss-lint"), "dir");
  symlinkSync(join(REPO, "node_modules/tailwindcss"), join(dir, "node_modules/tailwindcss"), "dir");
  writeFileSync(
    join(dir, "app.css"),
    `@import "tailwindcss";\n@theme { --color-brand: red; }\n@source not inline("hidden-class");\n`,
  );
  const gen = join(dir, "biome-tailwindcss-lint.gen.ts");
  execFileSync(process.execPath, [join(REPO, "cli/gen.ts"), "--css", join(dir, "app.css"), "--out", gen], {
    cwd: dir,
    encoding: "utf8",
    env: { ...process.env },
  });
  // The gen CLI resolves paths relative to its own location inside the
  // symlinked package; rewrite the import to the absolute package location.
  const body = readFileSync(gen, "utf8");
  const rewritten = body.replace(/from "[^"]*\/mod\.ts"/, `from "${join(REPO, "mod.ts")}"`);
  writeFileSync(gen, rewritten);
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
});
