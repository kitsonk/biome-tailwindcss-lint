import { describe, expect, it } from "vitest";
import { runLint, runLintFixed } from "../helpers/runBiome.ts";

const DEPRECATED_MESSAGE = "`@variant` is deprecated for defining custom variants. Use `@custom-variant` instead.";

describe("deprecatedAtRule", () => {
  it("plain class strings produce no diagnostics", () => {
    const r = runLint({
      "example.ts": `const buttonClass = "bg-blue-500 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded";\n`,
    });
    expect(r.diagnostics).toEqual([]);
  });

  it("template literal: deprecated @variant definition form", () => {
    const source = "const css = `@variant dark (&:where(.dark, .dark *));`;\n";
    const r = runLint({ "example.ts": source });
    expect(r.diagnostics).toHaveLength(1);
    expect(r.diagnostics[0]?.message).toBe(DEPRECATED_MESSAGE);
    const fixed = runLintFixed({ "example.ts": source });
    expect(fixed["example.ts"]).toBe("const css = `@custom-variant dark (&:where(.dark, .dark *));`;\n");
  });

  it("double-quoted string: same diagnostic + fix", () => {
    const source = 'const css = "@variant foo (&:hover);";\n';
    const r = runLint({ "example.ts": source });
    expect(r.diagnostics).toHaveLength(1);
    expect(r.diagnostics[0]?.message).toBe(DEPRECATED_MESSAGE);
    expect(runLintFixed({ "example.ts": source })["example.ts"]).toBe(
      'const css = "@custom-variant foo (&:hover);";\n',
    );
  });

  it("single-quoted string: same diagnostic", () => {
    const r = runLint({ "example.ts": "const css = '@variant bar (&:focus);';\n" });
    expect(r.diagnostics).toHaveLength(1);
    expect(r.diagnostics[0]?.message).toBe(DEPRECATED_MESSAGE);
  });

  it("block form @variant is not flagged", () => {
    const r = runLint({ "example.ts": "const css = `@variant dark { .x { color: red } }`;\n" });
    expect(r.diagnostics).toEqual([]);
  });

  it("multiple definitions in one string are fixed in one --write", () => {
    const source = "const css = `@variant a (&:hover); @variant b (&:focus);`;\n";
    const r = runLint({ "example.ts": source });
    expect(r.diagnostics).toHaveLength(2);
    for (const d of r.diagnostics) expect(d.message).toBe(DEPRECATED_MESSAGE);
    expect(runLintFixed({ "example.ts": source })["example.ts"]).toBe(
      "const css = `@custom-variant a (&:hover); @custom-variant b (&:focus);`;\n",
    );
  });

  it("template with expressions is skipped", () => {
    // biome-ignore lint/suspicious/noTemplateCurlyInString: fixture needs a literal template expression
    const r = runLint({ "example.ts": "const css = `@variant dark (&:where(.dark)); ${x}`;\n" });
    expect(r.diagnostics).toEqual([]);
  });
});
