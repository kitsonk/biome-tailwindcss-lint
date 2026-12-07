import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CSS_ENV, discoverProjectCssPath, loadStylesheetText } from "../cli/cssDiscovery.ts";
import { REPO } from "./helpers/runBiome.ts";

describe("discoverProjectCssPath", () => {
  it("finds app.css with tailwind import", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tw-discovery-"));
    try {
      const cssPath = join(dir, "app.css");
      writeFileSync(cssPath, `@import "tailwindcss";\n@source not inline("flex");\n`);
      expect(await discoverProjectCssPath(dir)).toBe(cssPath);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("respects BIOME_TAILWINDCSS_LINT_CSS", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tw-discovery-"));
    try {
      const cssPath = join(dir, "custom-entry.css");
      writeFileSync(cssPath, `@import "tailwindcss";\n`);
      writeFileSync(join(dir, "app.css"), `@import "tailwindcss";\n`);
      const prev = process.env[CSS_ENV];
      process.env[CSS_ENV] = cssPath;
      try {
        expect(await discoverProjectCssPath(dir)).toBe(cssPath);
      } finally {
        if (prev === undefined) delete process.env[CSS_ENV];
        else process.env[CSS_ENV] = prev;
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

/** Fixture package whose `exports: {}` hides its CSS from require.resolve. */
function makeScopeLib(dir: string): void {
  const pkg = join(dir, "node_modules/@scope/lib");
  mkdirSync(pkg, { recursive: true });
  writeFileSync(join(pkg, "package.json"), `{"name":"@scope/lib","exports":{}}`);
  writeFileSync(join(pkg, "thing.css"), `--from-thing: 1;`);
  writeFileSync(join(pkg, "other.css"), `--from-other: 1;`);
}
describe("loadStylesheetText", () => {
  it("inlines the tailwindcss import", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tw-discover-"));
    try {
      mkdirSync(join(dir, "node_modules/@kitsonk"), { recursive: true });
      symlinkSync(join(REPO, "node_modules/tailwindcss"), join(dir, "node_modules/tailwindcss"), "dir");
      writeFileSync(join(dir, "app.css"), `@import "tailwindcss";\n@theme { --color-brand: red; }\n`);
      const text = await loadStylesheetText(join(dir, "app.css"));
      expect(text).toContain("--color-brand");
      expect(text).not.toContain('@import "tailwindcss";');
      expect(text.length).toBeGreaterThan(1000);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("resolves bare specifiers via node_modules walk when exports hides the file", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tw-discover-"));
    try {
      makeScopeLib(dir);
      writeFileSync(
        join(dir, "app.css"),
        `@import "@scope/lib/thing.css";\n@import "@scope/lib/other";\n@theme { --color-brand: red; }`,
      );
      const text = await loadStylesheetText(join(dir, "app.css"));
      expect(text).toContain("--from-thing");
      expect(text).toContain("--from-other");
      expect(text).toContain("--color-brand");
      expect(text).not.toContain('@import "@scope/lib');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("resolves bare specifiers inside nested imports", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tw-discover-"));
    try {
      makeScopeLib(dir);
      writeFileSync(join(dir, "app.css"), `@import "./nested.css";`);
      writeFileSync(join(dir, "nested.css"), `@import "@scope/lib/thing.css";`);
      const text = await loadStylesheetText(join(dir, "app.css"));
      expect(text).toContain("--from-thing");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("missing bare specifier throws", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tw-discover-"));
    try {
      writeFileSync(join(dir, "app.css"), `@import "nope-pkg/x.css";`);
      await expect(loadStylesheetText(join(dir, "app.css"))).rejects.toThrow(
        "Cannot read @import target: nope-pkg/x.css",
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
