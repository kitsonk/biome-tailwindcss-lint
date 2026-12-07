import { describe, expect, it } from "vitest";
import { loadDesignSystemFromCss, screensFromThemeEntries } from "../../src/designSystem.ts";
import { STOCK_CSS } from "../../src/stockCss.gen.ts";
import { validateScreenName } from "../../src/util/screens.ts";
import { runLint, runLintFixed } from "../helpers/runBiome.ts";

describe("invalidScreen", () => {
  it("@screen sm is valid", () => {
    expect(runLint({ "example.ts": "const css = `@screen sm { .x { color: red } }`;\n" }).diagnostics).toEqual([]);
  }, 240_000); // 240s: canonicalizeCandidates ~40s first call in Boa

  it("@screen small suggests sm + autofix", () => {
    const source = "const css = `@screen small { .x { color: red } }`;\n";
    const r = runLint({ "example.ts": source });
    expect(r.diagnostics).toHaveLength(1);
    expect(r.diagnostics[0]?.message).toBe(
      "The screen 'small' does not exist in your theme config. Did you mean 'sm'?",
    );
    expect(runLintFixed({ "example.ts": source }, { unsafe: true })["example.ts"]).toBe(
      "const css = `@screen sm { .x { color: red } }`;\n",
    );
  }, 240_000); // 240s: canonicalizeCandidates ~40s first call in Boa

  it("@screen 2xl is valid", () => {
    expect(runLint({ "example.ts": "const css = `@screen 2xl { .x{} }`;\n" }).diagnostics).toEqual([]);
  }, 240_000); // 240s: canonicalizeCandidates ~40s first call in Boa

  it("validateScreenName messages", () => {
    const screens = ["sm", "md", "lg", "xl", "2xl"];
    expect(validateScreenName("sm", screens)).toBeNull();
    const bad = validateScreenName("small", screens);
    expect(bad?.message).toBe("The screen 'small' does not exist in your theme config. Did you mean 'sm'?");
    expect(bad?.suggestion).toBe("sm");
  }, 240_000); // 240s: canonicalizeCandidates ~40s first call in Boa

  it("screensFromThemeEntries from stock DS", async () => {
    const ds = await loadDesignSystemFromCss(STOCK_CSS, "<stock>");
    expect(ds.screens).toContain("sm");
    expect(ds.screens).toContain("md");
    expect(ds.screens).toContain("2xl");
    expect(
      screensFromThemeEntries([
        ["--breakpoint-sm", {}],
        ["--color-red-500", {}],
        ["--breakpoint-xs", {}],
      ]),
    ).toEqual(["sm", "xs"]);
  }, 240_000); // 240s: canonicalizeCandidates ~40s first call in Boa

  it("custom breakpoint xs with loadDesignSystemFromCss", async () => {
    const ds = await loadDesignSystemFromCss(
      `@import "tailwindcss";\n@theme {\n  --breakpoint-xs: 30rem;\n}\n`,
      "<custom>",
    );
    expect(ds.screens).toContain("xs");
    expect(validateScreenName("xs", ds.screens)).toBeNull();
  }, 240_000); // 240s: canonicalizeCandidates ~40s first call in Boa
});
