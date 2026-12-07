import { describe, expect, it } from "vitest";
import { runLint, runLintFixed } from "../helpers/runBiome.ts";

describe("invalidTailwindDirective", () => {
  it("@tailwind utilities is valid", () => {
    expect(runLint({ "example.ts": "const css = `@tailwind utilities;`;\n" }).diagnostics).toEqual([]);
  });

  it("@tailwind utilities source(…) is valid for this rule", () => {
    expect(runLint({ "example.ts": "const css = `@tailwind utilities source('../app');`;\n" }).diagnostics).toEqual([]);
  });

  it("@tailwind base and preflight removed in v4", () => {
    const source = `
    const css = \`
      @tailwind base;
      @tailwind preflight;
    \`;
  `;
    const r = runLint({ "example.ts": source });
    expect(r.diagnostics.map((d) => d.message)).toEqual([
      `'@tailwind base' is no longer available in v4. Use '@import "tailwindcss/preflight"' instead.`,
      `'@tailwind preflight' is no longer available in v4. Use '@import "tailwindcss/preflight"' instead.`,
    ]);
    expect(runLintFixed({ "example.ts": source })["example.ts"]).toBe(source);
  });

  it("@tailwind components/screens/variants → utilities autofix", () => {
    const source = `
    const css = \`
      @tailwind components;
      @tailwind screens;
      @tailwind variants;
    \`;
  `;
    const r = runLint({ "example.ts": source });
    expect(r.diagnostics.map((d) => d.message)).toEqual([
      `'@tailwind components' is no longer available in v4. Use '@tailwind utilities' instead.`,
      `'@tailwind screens' is no longer available in v4. Use '@tailwind utilities' instead.`,
      `'@tailwind variants' is no longer available in v4. Use '@tailwind utilities' instead.`,
    ]);
    expect(runLintFixed({ "example.ts": source }, { unsafe: true })["example.ts"]).toBe(`
    const css = \`
      @tailwind utilities;
      @tailwind utilities;
      @tailwind utilities;
    \`;
  `);
  });

  it("@tailwind unknown value", () => {
    const r = runLint({ "example.ts": "const css = `@tailwind garbage;`;\n" });
    expect(r.diagnostics).toHaveLength(1);
    expect(r.diagnostics[0]?.message).toBe("'garbage' is not a valid value.");
  });
});
