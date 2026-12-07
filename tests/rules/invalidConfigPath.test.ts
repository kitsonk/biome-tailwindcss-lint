import { describe, expect, it } from "vitest";
import { loadDesignSystemFromCss } from "../../src/designSystem.ts";
import { STOCK_CSS } from "../../src/stockCss.gen.ts";
import { findThemeHelpers } from "../../src/util/themeHelpers.ts";
import { suggestAlternativeThemeKeys, validateV4ThemePath } from "../../src/util/themePath.ts";
import { runLint, runLintFixed } from "../helpers/runBiome.ts";

describe("invalidConfigPath", () => {
  it("plugin: theme typo + autofix", () => {
    const source = "const css = `.test { color: theme(--color-red-901); }`;\n";
    const r = runLint({ "example.ts": source });
    expect(r.diagnostics).toHaveLength(1);
    expect(r.diagnostics[0]?.message).toBe(
      "'--color-red-901' does not exist in your theme. Did you mean '--color-red-900'?",
    );
    expect(runLintFixed({ "example.ts": source }, { unsafe: true })["example.ts"]).toBe(
      "const css = `.test { color: theme(--color-red-900); }`;\n",
    );
  }, 240_000); // 240s: canonicalizeCandidates ~40s first call in Boa

  it("plugin: valid theme path", () => {
    expect(runLint({ "example.ts": "const css = `.test { color: theme(--color-red-900); }`;\n" }).diagnostics).toEqual(
      [],
    );
  }, 240_000); // 240s: canonicalizeCandidates ~40s first call in Boa

  it("plugin: legacy dotted invalid", () => {
    const source = "const css = `.test { color: theme(colors.red.901); }`;\n";
    const r = runLint({ "example.ts": source });
    expect(r.diagnostics).toHaveLength(1);
    expect(r.diagnostics[0]?.message).toBe("'colors.red.901' does not exist in your theme config.");
  }, 240_000); // 240s: canonicalizeCandidates ~40s first call in Boa

  it("validateV4ThemePath stock fixtures", async () => {
    const ds = await loadDesignSystemFromCss(STOCK_CSS, "<stock>");
    expect(validateV4ThemePath(ds, "--color-red-900").isValid).toBe(true);
    expect(validateV4ThemePath(ds, "colors.red.900").isValid).toBe(true);

    const badCssVar = validateV4ThemePath(ds, "--color-red-901");
    expect(badCssVar.isValid).toBe(false);
    if (!badCssVar.isValid) {
      expect(badCssVar.reason).toBe("'--color-red-901' does not exist in your theme. Did you mean '--color-red-900'?");
      expect(badCssVar.suggestion).toBe("--color-red-900");
    }

    const badNs = validateV4ThemePath(ds, "--colors-red-901");
    expect(badNs.isValid).toBe(false);
    if (!badNs.isValid) {
      expect(badNs.reason).toBe("'--colors-red-901' does not exist in your theme. Did you mean '--color-red-900'?");
    }

    const far = validateV4ThemePath(ds, "--font-obliqueness-90");
    expect(far.isValid).toBe(false);
    if (!far.isValid) {
      expect(far.reason).toBe("'--font-obliqueness-90' does not exist in your theme.");
      expect(far.suggestion).toBeUndefined();
    }

    const legacyBad = validateV4ThemePath(ds, "colors.red.901");
    expect(legacyBad.isValid).toBe(false);
    if (!legacyBad.isValid) {
      expect(legacyBad.reason).toBe("'colors.red.901' does not exist in your theme config.");
      expect(legacyBad.suggestion).toBeUndefined();
    }
  }, 240_000); // 240s: canonicalizeCandidates ~40s first call in Boa

  it("suggestAlternativeThemeKeys max distance", async () => {
    const ds = await loadDesignSystemFromCss(STOCK_CSS, "<stock>");
    expect(suggestAlternativeThemeKeys("--color-red-901", ds.themeKeys)).toEqual(["--color-red-900"]);
    expect(suggestAlternativeThemeKeys("colors.red.901", ds.themeKeys)).toEqual([]);
  }, 240_000); // 240s: canonicalizeCandidates ~40s first call in Boa

  it("findThemeHelpers extracts path ranges", () => {
    const text = `.test { color: theme(--color-red-901); }`;
    const hits = findThemeHelpers(text);
    expect(hits).toHaveLength(1);
    expect(hits[0]?.path).toBe("--color-red-901");
    expect(text.slice(...(hits[0]?.pathRange ?? []))).toBe("--color-red-901");
  }, 240_000); // 240s: canonicalizeCandidates ~40s first call in Boa

  it("findThemeHelpers strips quotes and defaults", () => {
    const text = `a { x: theme('colors.red.900' / 50%); y: --theme(--color-red-900 inline); }`;
    expect(
      findThemeHelpers(text)
        .map((h) => h.path)
        .sort(),
    ).toEqual(["--color-red-900", "colors.red.900"]);
  }, 240_000); // 240s: canonicalizeCandidates ~40s first call in Boa

  it("findThemeHelpers skips @import theme() and var()", () => {
    const text = `@import "tailwindcss" theme(default);\n.a { color: var(--x); }`;
    expect(findThemeHelpers(text)).toEqual([]);
  }, 240_000); // 240s: canonicalizeCandidates ~40s first call in Boa
});
