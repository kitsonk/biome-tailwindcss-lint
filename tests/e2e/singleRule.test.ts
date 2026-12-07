import { describe, expect, it } from "vitest";
import { runLint } from "../helpers/runBiome.ts";

// Each rule loaded alone (not the full preset): exactly its diagnostics,
// nothing from other rules — distinguishes "rule fired" from "manifest wired".
describe("single-rule plugin entries", () => {
  it("suggestCanonicalClasses fires alone", () => {
    const r = runLint(
      { "example.tsx": 'const el = <div class="mt-[16px]" />;\n' },
      { plugins: ["@kitsonk/biome-tailwindcss-lint/suggestCanonicalClasses"], symlinkPackage: true },
    );
    expect(r.diagnostics.map((d) => d.message)).toEqual(["The class `mt-[16px]` can be written as `mt-4`"]);
  }, 240_000);

  it("deprecatedAtRule fires alone, silent surface for other rules", () => {
    const r = runLint(
      { "example.ts": "const css = `@variant dark (&:where(.dark));`;\n" },
      { plugins: ["@kitsonk/biome-tailwindcss-lint/deprecatedAtRule"], symlinkPackage: true },
    );
    expect(r.diagnostics.map((d) => d.message)).toEqual([
      "`@variant` is deprecated for defining custom variants. Use `@custom-variant` instead.",
    ]);
  }, 240_000);
});
