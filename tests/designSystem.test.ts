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

  it("loads when @apply references a plugin utility", async () => {
    const ds = await loadDesignSystemFromCss(
      '@plugin "daisyui";\n@theme { --color-brand: red; }\n@layer base { body { @apply text-base-content/70; } }',
      "test",
    );
    expect(ds.resolveThemeValue("--color-brand")).toBe("red");
  });

  it("loads when @apply uses an unknown variant", async () => {
    const ds = await loadDesignSystemFromCss(`.x { @apply nosuchvariant:font-bold; }\n${STOCK_CSS}`, "test");
    expect(ds.resolveThemeValue("--color-red-500")).toBeDefined();
  });

  it("loads with multiple unknown @apply utilities", async () => {
    const ds = await loadDesignSystemFromCss(
      `@theme { --color-brand: red; }\n.x { @apply nope-one; }\n.y { @apply nope-two; }`,
      "test",
    );
    expect(ds.resolveThemeValue("--color-brand")).toBe("red");
  });

  it("loads semicolon-less @apply at block end", async () => {
    const ds = await loadDesignSystemFromCss(`.x { @apply text-base-content/70 }\n${STOCK_CSS}`, "test");
    expect(ds.resolveThemeValue("--color-red-500")).toBeDefined();
  });

  it("loads @utility whose only body is an unknown @apply", async () => {
    const ds = await loadDesignSystemFromCss(`@utility btn-x { @apply text-base-content/70; }\n${STOCK_CSS}`, "test");
    expect(ds.canonicalizeCandidates(["btn-x"])).toEqual(["btn-x"]);
  });

  it("preserves known @apply inside @utility", async () => {
    const ds = await loadDesignSystemFromCss(`@utility btn-x { @apply font-bold; }\n${STOCK_CSS}`, "test");
    expect(ds.candidatesToAst(["btn-x"])[0]?.some((n) => n.nodes?.some((m) => m.property === "font-weight"))).toBe(
      true,
    );
  });

  it("still rejects unknown @variant", async () => {
    await expect(
      loadDesignSystemFromCss(`.x { @variant nosuchbtn { color: red; } }\n${STOCK_CSS}`, "test"),
    ).rejects.toThrow("Cannot use `@variant` with unknown variant");
  });

  it("preserves a known @apply when another @apply is unknown", async () => {
    const ds = await loadDesignSystemFromCss(
      `@utility btn-x { @apply font-bold; }\n.y { @apply nope-one; }\n${STOCK_CSS}`,
      "test",
    );
    expect(ds.candidatesToAst(["btn-x"])[0]?.some((n) => n.nodes?.some((m) => m.property === "font-weight"))).toBe(
      true,
    );
  });

  it("does not rewrite @apply text inside strings", async () => {
    const ds = await loadDesignSystemFromCss(
      `@utility btn-x { content: "@apply nope-two;"; @apply font-bold; }\n.y { @apply nope-two; }\n${STOCK_CSS}`,
      "test",
    );
    const ast = ds.candidatesToAst(["btn-x"]);
    expect(JSON.stringify(ast)).toContain("@apply nope-two;");
    expect(ast[0]?.some((n) => n.nodes?.some((m) => m.property === "font-weight"))).toBe(true);
  });

  it("surfaces the @variant error after removing an unknown @apply", async () => {
    await expect(
      loadDesignSystemFromCss(
        `.x { @apply nope-one; }\n.y { @variant nosuchbtn { color: red; } }\n${STOCK_CSS}`,
        "test",
      ),
    ).rejects.toThrow("Cannot use `@variant` with unknown variant");
  });

  it("loads when more distinct @apply utilities are unknown than the removal cap", async () => {
    const rules = Array.from({ length: 20 }, (_, i) => `.x${i} { @apply nope-${i}; }`).join("\n");
    const ds = await loadDesignSystemFromCss(`${rules}\n@theme { --color-brand: red; }`, "test");
    expect(ds.resolveThemeValue("--color-brand")).toBe("red");
  });
});
