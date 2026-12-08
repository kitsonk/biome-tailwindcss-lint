import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { REPO } from "../helpers/runBiome.ts";

function runGen(args: string[], cwd: string): { status: number; stderr: string } {
  const r = spawnSync(process.execPath, [join(REPO, "cli/gen.ts"), ...args], {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (r.error) return { status: 1, stderr: String(r.error) };
  return { status: r.status ?? 1, stderr: r.stderr ?? "" };
}

describe("gen CLI", () => {
  it("missing flag value errors clearly", () => {
    const dir = mkdtempSync(join(tmpdir(), "tw-gencli-"));
    try {
      const r = runGen(["--css"], dir);
      expect(r.status).toBe(2);
      expect(r.stderr).toContain("Missing value for --css");
      const r2 = runGen(["--out"], dir);
      expect(r2.status).toBe(2);
      expect(r2.stderr).toContain("Missing value for --out");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("unknown argument exits 2", () => {
    const dir = mkdtempSync(join(tmpdir(), "tw-gencli-"));
    try {
      const r = runGen(["--bogus"], dir);
      expect(r.status).toBe(2);
      expect(r.stderr).toContain("Unknown argument: --bogus");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("no entry found exits 1 with the discovery hint", () => {
    const dir = mkdtempSync(join(tmpdir(), "tw-gencli-"));
    try {
      const r = runGen([], dir);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("No Tailwind CSS entry found; pass --css or set BIOME_TAILWINDCSS_LINT_CSS");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("unresolved @import fails instead of silently emptying", () => {
    const dir = mkdtempSync(join(tmpdir(), "tw-gencli-"));
    try {
      writeFileSync(join(dir, "app.css"), `@import "tailwindcss";\n@import "./missing.css";\n`);
      const r = runGen(["--css", join(dir, "app.css"), "--out", join(dir, "gen.ts")], dir);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("Failed to read Tailwind CSS entry");
      expect(r.stderr).toContain("Cannot read @import target");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("@plugin warns and is stripped", () => {
    const dir = mkdtempSync(join(tmpdir(), "tw-gencli-"));
    try {
      writeFileSync(
        join(dir, "app.css"),
        `@plugin "daisyui";\n@import "./nested.css";\n@theme { --color-brand: red; }`,
      );
      writeFileSync(join(dir, "nested.css"), `@plugin "choices.js";\n`);
      const r = runGen(["--css", join(dir, "app.css"), "--out", join(dir, "gen.ts")], dir);
      expect(r.status).toBe(0);
      expect(r.stderr).toContain('Warning: @plugin "daisyui" is not applied');
      expect(r.stderr).toContain('Warning: @plugin "choices.js" is not applied');
      const gen = readFileSync(join(dir, "gen.ts"), "utf8");
      expect(gen).not.toContain("@plugin");
      expect(gen).toContain("--color-brand");
      expect(gen).toContain("stripped JS directive");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("@plugin with options block warns and is stripped", () => {
    const dir = mkdtempSync(join(tmpdir(), "tw-gencli-"));
    try {
      writeFileSync(
        join(dir, "app.css"),
        `@plugin "daisyui" { themes: light --default, dark --prefersdark; }\n@theme { --color-brand: red; }`,
      );
      const r = runGen(["--css", join(dir, "app.css"), "--out", join(dir, "gen.ts")], dir);
      expect(r.status).toBe(0);
      expect(r.stderr).toContain('Warning: @plugin "daisyui" is not applied');
      const gen = readFileSync(join(dir, "gen.ts"), "utf8");
      expect(gen).not.toContain("@plugin");
      expect(gen).not.toContain("themes:");
      expect(gen).toContain("--color-brand");
      expect(gen).toContain("stripped JS directive");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("@config warns and is stripped", () => {
    const dir = mkdtempSync(join(tmpdir(), "tw-gencli-"));
    try {
      writeFileSync(join(dir, "app.css"), `@config "./tw.config.js";\n@theme { --color-brand: red; }`);
      const r = runGen(["--css", join(dir, "app.css"), "--out", join(dir, "gen.ts")], dir);
      expect(r.status).toBe(0);
      expect(r.stderr).toContain('Warning: @config "./tw.config.js" is not applied');
      const gen = readFileSync(join(dir, "gen.ts"), "utf8");
      expect(gen).not.toContain("@config");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("symlinked directories are not walked", async () => {
    const { discoverProjectCssPath } = await import("../../cli/cssDiscovery.ts");
    const dir = mkdtempSync(join(tmpdir(), "tw-gencli-"));
    try {
      const big = join(dir, "big");
      mkdirSync(big);
      writeFileSync(join(big, "entry.css"), `@import "tailwindcss";\n`);
      symlinkSync(big, join(dir, "linked"), "dir");
      // The direct file is found; the walk must not descend into the symlinked
      // dir (which would loop back into the same tree on circular links).
      expect(await discoverProjectCssPath(dir)).toBe(join(big, "entry.css"));
      // Circular link: must terminate, not hang.
      symlinkSync(dir, join(big, "loop"), "dir");
      expect(await discoverProjectCssPath(dir)).toBe(join(big, "entry.css"));
      // Symlinked CSS file (common in monorepos): still discovered.
      const other = join(dir, "other");
      mkdirSync(other);
      writeFileSync(join(other, "zzz-real.css"), `@import "tailwindcss";\n`);
      const linkedPath = join(other, "aaa-linked.css");
      symlinkSync(join(other, "zzz-real.css"), linkedPath, "file");
      expect(await discoverProjectCssPath(other)).toBe(linkedPath);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("emits a stable ./node_modules specifier through a pnpm layout", () => {
    const dir = mkdtempSync(join(tmpdir(), "tw-gencli-"));
    try {
      writeFileSync(join(dir, "app.css"), `@theme { --color-brand: red; }\n`);
      const store = join(
        dir,
        "node_modules/.pnpm/@jsr+kitsonk__biome-tailwindcss-lint@0.1.1_abc123/node_modules/@jsr/kitsonk__biome-tailwindcss-lint",
      );
      mkdirSync(join(store, ".."), { recursive: true });
      symlinkSync(REPO, store, "dir");
      mkdirSync(join(dir, "node_modules/@jsr"), { recursive: true });
      symlinkSync(store, join(dir, "node_modules/@jsr/kitsonk__biome-tailwindcss-lint"), "dir");
      const r = runGen(["--css", "app.css", "--out", "biome-tailwindcss-lint.gen.ts"], dir);
      expect(r.status).toBe(0);
      const body = readFileSync(join(dir, "biome-tailwindcss-lint.gen.ts"), "utf8");
      expect(body).toContain(`from "./node_modules/@jsr/kitsonk__biome-tailwindcss-lint/mod.ts";`);
      expect(body).not.toContain(".pnpm");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("falls back to a ../-relative specifier when not installed under --out", () => {
    const dir = mkdtempSync(join(tmpdir(), "tw-gencli-"));
    try {
      writeFileSync(join(dir, "app.css"), `@theme { --color-brand: red; }\n`);
      const r = runGen(["--css", "app.css", "--out", "biome-tailwindcss-lint.gen.ts"], dir);
      expect(r.status).toBe(0);
      const body = readFileSync(join(dir, "biome-tailwindcss-lint.gen.ts"), "utf8");
      expect(body).toMatch(/from "\.\.\//);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
