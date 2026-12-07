import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { REPO } from "../helpers/runBiome.ts";

function runGen(args: string[], cwd: string): { status: number; stderr: string } {
  try {
    execFileSync(process.execPath, [join(REPO, "cli/gen.ts"), ...args], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { status: 0, stderr: "" };
  } catch (e) {
    const err = e as { stderr?: string; status?: number };
    return { status: err.status ?? 1, stderr: err.stderr ?? "" };
  }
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
});
