import { ast, defineRule, registerDiagnostic } from "@biomejs/runtime/plugin";
import type { LintDesignSystem } from "../designSystem.ts";
import { classListSource, classTokensFromSource } from "../util/classLists.ts";
import { replaceLiteralFix } from "../util/fix.ts";

/**
 *
 * Uses stock Tailwind v4 DesignSystem.canonicalizeCandidates (see designSystem.ts).
 * Scans JSX `class` / `className` static string values only.
 */

/** Default `tailwindCSS.rootFontSize` (16px root). */
const REM = 16;

export function createSuggestCanonicalClassesRule(ds: LintDesignSystem | null) {
  return defineRule({
    query: ast("JSX_ATTRIBUTE"),
    run(node) {
      if (!ds) return;
      const source = classListSource(node);
      if (!source) return;
      const tokens = classTokensFromSource(source);
      if (tokens.length === 0) return;

      type Hit = { message: string; start: number; end: number; canonical: string };
      const hits = new Map<string, Hit>();
      for (const { className, start, end } of tokens) {
        const [canonical] = ds.canonicalizeCandidates([className], { rem: REM });
        if (!canonical || canonical === className) continue;
        hits.set(className, {
          message: `The class \`${className}\` can be written as \`${canonical}\``,
          start,
          end,
          canonical,
        });
      }
      if (hits.size === 0) return;

      let newText = source.text;
      for (const hit of [...hits.values()].sort((a, b) => b.start - a.start)) {
        newText = newText.slice(0, hit.start) + hit.canonical + newText.slice(hit.end);
      }

      for (const hit of hits.values()) {
        const fix = source.contentToken
          ? replaceLiteralFix(
              source.node,
              source.contentToken,
              newText,
              `Replace class with \`${hit.canonical}\`.`,
              "safe",
            )
          : undefined;
        registerDiagnostic(source.node, "error", hit.message, fix);
      }
    },
  });
}
