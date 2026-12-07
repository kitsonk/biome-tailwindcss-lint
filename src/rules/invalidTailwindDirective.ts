import { ast, defineRule, registerDiagnostic } from "@biomejs/runtime/plugin";
import type { LintDesignSystem } from "../designSystem.ts";
import { staticStringRegion } from "../util/cssStrings.ts";
import { findAll } from "../util/findAll.ts";
import { replaceLiteralFix } from "../util/fix.ts";

/**
 */

// Boundary includes quotes/backticks. Value runs until `;` (standard CSS).
const PATTERN = /(?:[\s"'`]|^)@tailwind\s+(?<value>[^;]+)/g;

export type TailwindDirectiveDiagnosis = {
  message: string;
  /** When set, replace the full `@tailwind` value group with this string. */
  replacement?: string;
};

/**
 * Validate the text after `@tailwind` (v4 semantics).
 * Returns null if valid.
 */
export function validateTailwindDirectiveValue(layerName: string): TailwindDirectiveDiagnosis | null {
  const name = layerName.trim();

  // `@tailwind utilities` is valid
  if (name === "utilities") {
    return null;
  }

  // `@tailwind base | preflight` do not exist in v4
  if (name === "base" || name === "preflight") {
    return {
      message: `'@tailwind ${name}' is no longer available in v4. Use '@import "tailwindcss/preflight"' instead.`,
    };
  }

  // `@tailwind components | screens | variants` do not exist in v4
  if (name === "components" || name === "screens" || name === "variants") {
    return {
      message: `'@tailwind ${name}' is no longer available in v4. Use '@tailwind utilities' instead.`,
      replacement: "utilities",
    };
  }

  const parts = name.split(/\s+/);

  // `@tailwind utilities source(…)` is valid
  if (parts[0] === "utilities" && parts[1]?.startsWith("source(")) {
    return null;
  }

  return {
    message: `'${name}' is not a valid value.`,
  };
}

export function createInvalidTailwindDirectiveRule(_ds: LintDesignSystem | null) {
  return defineRule({
    query: ast("JS_STRING_LITERAL_EXPRESSION", "JS_TEMPLATE_EXPRESSION"),
    run(node) {
      const region = staticStringRegion(node);
      if (!region) return;

      type Hit = {
        message: string;
        start: number;
        end: number;
        value: string;
        replacement?: string;
      };
      const hits: Hit[] = [];
      for (const match of findAll(PATTERN, region.text)) {
        const value = match.groups?.value;
        if (value == null) continue;
        const valueStartInMatch = match[0].length - value.length;
        const localStart = match.index + valueStartInMatch;
        const localEnd = match.index + match[0].length;
        const result = validateTailwindDirectiveValue(value);
        if (!result) continue;
        hits.push({
          message: result.message,
          start: localStart,
          end: localEnd,
          value,
          replacement: result.replacement,
        });
      }
      if (hits.length === 0) return;

      let newText = region.text;
      for (const hit of [...hits].sort((a, b) => b.start - a.start)) {
        if (!hit.replacement) continue;
        newText = newText.slice(0, hit.start) + hit.replacement + newText.slice(hit.end);
      }

      for (const hit of hits) {
        const fix =
          hit.replacement && region.contentToken
            ? replaceLiteralFix(
                node,
                region.contentToken,
                newText,
                `Replace '@tailwind ${hit.value.trim()}' with '@tailwind ${hit.replacement}'.`,
                "unsafe",
              )
            : undefined;
        registerDiagnostic(node, "error", hit.message, fix);
      }
    },
  });
}
