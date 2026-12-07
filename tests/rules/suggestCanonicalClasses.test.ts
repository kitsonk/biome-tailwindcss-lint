import { describe, expect, it } from "vitest";
import { runLint, runLintFixed } from "../helpers/runBiome.ts";

describe("suggestCanonicalClasses", () => {
  it("jsx class: mt-[16px] → mt-4", () => {
    const source = 'const el = <div class="mt-[16px]" />;\n';
    const r = runLint({ "example.tsx": source });
    const canonical = r.diagnostics.filter((d) => d.message.startsWith("The class"));
    expect(canonical).toHaveLength(1);
    expect(canonical[0]?.message).toBe("The class `mt-[16px]` can be written as `mt-4`");
    expect(runLintFixed({ "example.tsx": source })["example.tsx"]).toBe('const el = <div class="mt-4" />;\n');
  }, 240_000); // 240s: canonicalizeCandidates ~40s first call in Boa

  it("jsx className: multiple non-canonical classes", () => {
    const source = 'const el = <div className="[@media_print]:flex [color:red]/50" />;\n';
    const r = runLint({ "example.tsx": source });
    expect(r.diagnostics.filter((d) => d.message.startsWith("The class")).map((d) => d.message)).toEqual([
      "The class `[@media_print]:flex` can be written as `print:flex`",
      "The class `[color:red]/50` can be written as `text-[red]/50`",
    ]);
    expect(runLintFixed({ "example.tsx": source })["example.tsx"]).toBe(
      'const el = <div className="print:flex text-[red]/50" />;\n',
    );
  }, 240_000); // 240s: canonicalizeCandidates ~40s first call in Boa

  it("jsx class: already canonical produces no diagnostic", () => {
    expect(runLint({ "example.tsx": 'const el = <div class="flex" />;\n' }).diagnostics).toEqual([]);
  }, 240_000); // 240s: canonicalizeCandidates ~40s first call in Boa

  it("jsx class with expression string literal", () => {
    const r = runLint({ "example.tsx": 'const el = <div class={"mt-[16px]"} />;\n' });
    const canonical = r.diagnostics.filter((d) => d.message.startsWith("The class"));
    expect(canonical).toHaveLength(1);
    expect(canonical[0]?.message).toBe("The class `mt-[16px]` can be written as `mt-4`");
  }, 240_000); // 240s: canonicalizeCandidates ~40s first call in Boa

  it("jsx class with static template literal", () => {
    const r = runLint({ "example.tsx": "const el = <div class={`mt-[16px]`} />;\n" });
    const canonical = r.diagnostics.filter((d) => d.message.startsWith("The class"));
    expect(canonical).toHaveLength(1);
    expect(canonical[0]?.message).toBe("The class `mt-[16px]` can be written as `mt-4`");
  }, 240_000); // 240s: canonicalizeCandidates ~40s first call in Boa

  it("jsx class with dynamic template is skipped", () => {
    // biome-ignore lint/suspicious/noTemplateCurlyInString: fixture needs a literal template expression
    expect(runLint({ "example.tsx": "const el = <div class={`mt-${n}`} />;\n" }).diagnostics).toEqual([]);
  }, 240_000); // 240s: canonicalizeCandidates ~40s first call in Boa

  it("bare string mt-[16px] is not flagged (JSX surface only)", () => {
    expect(runLint({ "example.ts": 'const x = "mt-[16px]";\n' }).diagnostics).toEqual([]);
  }, 240_000); // 240s: canonicalizeCandidates ~40s first call in Boa

  it("multi-class list only flags non-canonical tokens", () => {
    const r = runLint({ "example.tsx": 'const el = <div class="flex mt-[16px] block" />;\n' });
    const canonical = r.diagnostics.filter((d) => d.message.startsWith("The class"));
    expect(canonical).toHaveLength(1);
    expect(canonical[0]?.message).toBe("The class `mt-[16px]` can be written as `mt-4`");
  }, 240_000); // 240s: canonicalizeCandidates ~40s first call in Boa
});
