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
});
