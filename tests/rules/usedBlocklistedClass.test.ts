import { describe, expect, it } from "vitest";
import { loadDesignSystemFromCss } from "../../src/designSystem.ts";
import { STOCK_CSS } from "../../src/stockCss.gen.ts";
import { runLint } from "../helpers/runBiome.ts";

describe("usedBlocklistedClass", () => {
  it("DesignSystem: @source not inline populates invalidCandidates", async () => {
    const css = `@import "tailwindcss";\n@source not inline("{,hover:}flex");\n`;
    const ds = await loadDesignSystemFromCss(css, "<project>");
    expect(ds.invalidCandidates.has("flex")).toBe(true);
    expect(ds.invalidCandidates.has("hover:flex")).toBe(true);
    expect(ds.invalidCandidates.has("underline")).toBe(false);
  });

  it("DesignSystem: stock has empty invalidCandidates", async () => {
    const ds = await loadDesignSystemFromCss(STOCK_CSS, "<stock>");
    expect(ds.invalidCandidates.size).toBe(0);
  });

  it("stock rules: no test-decorated diagnostics on plain classes", () => {
    expect(runLint({ "example.tsx": 'const el = <div class="flex" />;\n' }).diagnostics).toEqual([]);
  });
});
