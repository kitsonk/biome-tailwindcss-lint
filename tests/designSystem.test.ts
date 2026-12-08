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

describe("loadDesignSystemFromCss (@plugin/@config)", () => {
  it.each([
    ["plain @plugin", '@plugin "daisyui";\n@theme { --color-brand: red; }'],
    [
      "@plugin with options block",
      '@plugin "daisyui" { themes: light --default, dark --prefersdark; }\n@theme { --color-brand: red; }',
    ],
    ["@config", '@config "./tw.config.js";\n@theme { --color-brand: red; }'],
    ["@plugin url() form", '@plugin url("daisyui");\n@theme { --color-brand: red; }'],
  ])("loads %s", async (_name: string, css: string) => {
    const ds = await loadDesignSystemFromCss(css, "test");
    expect(ds.resolveThemeValue("--color-brand")).toBe("red");
  });

  it("canonicalizes stock CSS with @plugin options block", async () => {
    const ds = await loadDesignSystemFromCss(`@plugin "daisyui" { themes: light --default; }\n${STOCK_CSS}`, "test");
    expect(ds.canonicalizeCandidates(["mt-[16px]"], { rem: 16 })).toEqual(["mt-4"]);
  });
});
