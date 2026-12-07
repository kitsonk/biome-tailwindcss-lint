import { ast, defineRule, registerDiagnostic } from "@biomejs/runtime/plugin";
import type { LintDesignSystem } from "../designSystem.ts";
import { staticStringRegion } from "../util/cssStrings.ts";
import { replaceLiteralFix } from "../util/fix.ts";
import { findThemeHelpers } from "../util/themeHelpers.ts";
import { validateV4ThemePath } from "../util/themePath.ts";

/**
 *
 * Validates `theme(…)`, `--theme(…)`, and `config(…)` paths in string CSS.
 */

export function createInvalidConfigPathRule(ds: LintDesignSystem | null) {
  return defineRule({
    query: ast("JS_STRING_LITERAL_EXPRESSION", "JS_TEMPLATE_EXPRESSION"),
    run(node) {
      if (!ds) return;
      const region = staticStringRegion(node);
      if (!region) return;

      type Hit = {
        message: string;
        start: number;
        end: number;
        path: string;
        suggestion?: string;
      };
      const hits: Hit[] = [];
      for (const hit of findThemeHelpers(region.text)) {
        const result = validateV4ThemePath(ds, hit.path);
        if (result.isValid) continue;
        hits.push({
          message: result.reason,
          start: hit.pathRange[0],
          end: hit.pathRange[1],
          path: hit.path,
          suggestion: result.suggestion,
        });
      }
      if (hits.length === 0) return;

      let newText = region.text;
      for (const hit of [...hits].sort((a, b) => b.start - a.start)) {
        if (!hit.suggestion) continue;
        newText = newText.slice(0, hit.start) + hit.suggestion + newText.slice(hit.end);
      }

      for (const hit of hits) {
        const fix =
          hit.suggestion && region.contentToken
            ? replaceLiteralFix(
                node,
                region.contentToken,
                newText,
                `Replace '${hit.path}' with '${hit.suggestion}'.`,
                "unsafe",
              )
            : undefined;
        registerDiagnostic(node, "error", hit.message, fix);
      }
    },
  });
}
