import { describe, expect, it } from "vitest";
import { runLint } from "../helpers/runBiome.ts";

describe("manifest e2e", () => {
  it("preset recommended fires a stock rule", () => {
    const r = runLint(
      { "example.tsx": 'const el = <div class="mt-[16px]" />;\n' },
      { plugins: ["@kitsonk/biome-tailwindcss-lint/presets/recommended"], symlinkPackage: true },
    );
    expect(r.diagnostics.length).toBeGreaterThanOrEqual(1);
    const canonical = r.diagnostics.filter((d) => d.message.startsWith("The class"));
    expect(canonical[0]?.message).toBe("The class `mt-[16px]` can be written as `mt-4`");
  }, 240_000); // 240s: canonicalizeCandidates ~40s first call in Boa
});
