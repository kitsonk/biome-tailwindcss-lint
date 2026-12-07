import { describe, expect, it } from "vitest";
import { loadDesignSystemFromCss } from "../src/designSystem.ts";
import { STOCK_CSS } from "../src/stockCss.gen.ts";

describe("loadDesignSystemFromCss (stock)", () => {
  it("canonicalizes arbitrary values", async () => {
    const ds = await loadDesignSystemFromCss(STOCK_CSS, "<stock>");
    expect(ds.canonicalizeCandidates(["mt-[16px]"], { rem: 16 })).toEqual(["mt-4"]);
  });

  it("resolves stock theme values", async () => {
    const ds = await loadDesignSystemFromCss(STOCK_CSS, "<stock>");
    expect(ds.resolveThemeValue("--color-red-500")).toBeDefined();
    expect(ds.screens).toContain("md");
  });
});
