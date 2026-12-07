import { describe, expect, it } from "vitest";
import type { LintDesignSystem } from "../src/designSystem.ts";
import { closest, distance, levenshtein } from "../src/util/closest.ts";
import { joinWithAnd } from "../src/util/cssConflict.ts";
import { findAll } from "../src/util/findAll.ts";
import { findThemeHelpers } from "../src/util/themeHelpers.ts";
import { suggestAlternativeThemeKeys, validateV4ThemePath } from "../src/util/themePath.ts";

describe("closest", () => {
  it("computes levenshtein distance", () => {
    expect(levenshtein("", "")).toBe(0);
    expect(levenshtein("kitten", "sitting")).toBe(3);
    expect(distance("abc", "abc")).toBe(0);
  });

  it("picks closest with tie-breaks", () => {
    expect(closest("mdx", ["sm", "md", "lg"])).toBe("md");
    expect(closest("x", [])).toBeUndefined();
    expect(closest("cat", ["bat", "car"])).toBe("bat");
  });
});

describe("findAll", () => {
  it("collects global matches", () => {
    expect(findAll(/a/g, "banana").map((m) => m.index)).toEqual([1, 3, 5]);
    expect(findAll(/z/g, "abc")).toEqual([]);
  });
});

describe("findThemeHelpers", () => {
  it("extracts path + range", () => {
    const text = "color: theme(--color-red-500)";
    const hits = findThemeHelpers(text);
    expect(hits).toHaveLength(1);
    expect(hits[0]?.path).toBe("--color-red-500");
    expect(text.slice(...(hits[0]?.pathRange ?? []))).toBe("--color-red-500");
  });

  it("skips var() and import options", () => {
    expect(findThemeHelpers("color: var(--x)")).toEqual([]);
    expect(findThemeHelpers('@import "tailwindcss" theme(--x)')).toEqual([]);
  });

  it("clips at default slash", () => {
    const hits = findThemeHelpers("theme(--color-red-500 / red)");
    expect(hits[0]?.path).toBe("--color-red-500");
  });
});

describe("themePath", () => {
  const ds = {
    resolveThemeValue: (p: string) => (p === "--color-red-500" ? "red" : undefined),
    themeKeys: ["--color-red-500", "--color-blue-500"],
  } as unknown as LintDesignSystem;

  it("validates paths", () => {
    expect(validateV4ThemePath(ds, "--color-red-500")).toEqual({ isValid: true });
    const bad = validateV4ThemePath(ds, "--color-nope");
    expect(bad.isValid).toBe(false);
    if (!bad.isValid) {
      expect(bad.reason).toContain("--color-nope");
    }
    const dotted = validateV4ThemePath(ds, "colors.nope");
    expect(dotted.isValid).toBe(false);
    if (!dotted.isValid) {
      expect(dotted.reason).toContain("theme config");
    }
  });

  it("suggests alternative keys", () => {
    expect(suggestAlternativeThemeKeys("--color-red-501", ds.themeKeys)).toEqual(["--color-red-500"]);
    expect(suggestAlternativeThemeKeys("colors.red", ds.themeKeys)).toEqual([]);
  });
});

describe("joinWithAnd", () => {
  it("joins names", () => {
    expect(joinWithAnd(["a"])).toBe("a");
    expect(joinWithAnd(["a", "b"])).toBe("a and b");
    expect(joinWithAnd(["a", "b", "c"])).toBe("a, b and c");
  });
});
