import { describe, expect, it } from "vitest";
import { loadDesignSystemFromCss } from "../../src/designSystem.ts";
import { STOCK_CSS } from "../../src/stockCss.gen.ts";
import type { ClassToken } from "../../src/util/classLists.ts";
import { findConflicts, formatCssConflictMessage, recordClassDetails } from "../../src/util/cssConflict.ts";
import { runLint } from "../helpers/runBiome.ts";

function tokens(...names: string[]): ClassToken[] {
  let i = 0;
  return names.map((className) => {
    const t: ClassToken = { className, start: i, end: i + className.length };
    i += className.length + 1;
    return t;
  });
}

describe("cssConflict", () => {
  it("core: max-w-4xl vs max-w-6xl", async () => {
    const ds = await loadDesignSystemFromCss(STOCK_CSS, "<stock>");
    const names = ["max-w-4xl", "max-w-6xl"];
    const pairs = [...findConflicts(tokens(...names), recordClassDetails(ds, names))];
    expect(pairs).toHaveLength(2);
    expect(pairs[0]?.[0]?.className).toBe("max-w-4xl");
    expect(pairs[0]?.[1]?.map((t) => t.className)).toEqual(["max-w-6xl"]);
    expect(pairs[1]?.[0]?.className).toBe("max-w-6xl");
  });

  it("core: flex vs block", async () => {
    const ds = await loadDesignSystemFromCss(STOCK_CSS, "<stock>");
    const names = ["flex", "block"];
    expect([...findConflicts(tokens(...names), recordClassDetails(ds, names))]).toHaveLength(2);
  });

  it("core: px-1 vs hover:px-1 no conflict", async () => {
    const ds = await loadDesignSystemFromCss(STOCK_CSS, "<stock>");
    const names = ["px-1", "hover:px-1"];
    expect([...findConflicts(tokens(...names), recordClassDetails(ds, names))]).toEqual([]);
  });

  it("core: unknown + conflict still pairs", async () => {
    const ds = await loadDesignSystemFromCss(STOCK_CSS, "<stock>");
    const names = ["foo", "max-w-4xl", "max-w-6xl"];
    expect([...findConflicts(tokens(...names), recordClassDetails(ds, names))]).toHaveLength(2);
  });

  it("message format", () => {
    expect(formatCssConflictMessage("max-w-4xl", ["max-w-6xl"])).toBe(
      "'max-w-4xl' applies the same CSS properties as 'max-w-6xl'.",
    );
    expect(formatCssConflictMessage("a", ["b", "c"])).toBe("'a' applies the same CSS properties as 'b' and 'c'.");
  });

  it("plugin: JSX class list", () => {
    const r = runLint({ "example.tsx": 'const el = <div class="foo max-w-4xl max-w-6xl hover:underline" />;\n' });
    const conflicts = r.diagnostics.filter((d) => d.message.includes("applies the same CSS properties"));
    expect(conflicts.map((d) => d.message)).toEqual([
      "'max-w-4xl' applies the same CSS properties as 'max-w-6xl'.",
      "'max-w-6xl' applies the same CSS properties as 'max-w-4xl'.",
    ]);
  }, 240_000); // 240s: canonicalizeCandidates ~40s first call in Boa

  it("plugin: single class no diagnostic", () => {
    expect(runLint({ "example.tsx": 'const el = <div class="flex" />;\n' }).diagnostics).toEqual([]);
  });
});
