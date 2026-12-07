import { ast, defineRule, registerDiagnostic } from "@biomejs/runtime/plugin";
import type { LintDesignSystem } from "../designSystem.ts";
import { staticStringRegion } from "../util/cssStrings.ts";
import { findAll } from "../util/findAll.ts";
import { replaceLiteralFix } from "../util/fix.ts";
import { validateScreenName } from "../util/screens.ts";

/**
 *
 * Validates `@screen <name>` against DesignSystem theme breakpoints
 * (`--breakpoint-*` → names like `sm`, `md`, …).
 */

// Boundary includes quotes/backticks for CSS-in-JS strings.
const PATTERN = /(?:[\s"'`]|^)@screen\s+(?<screen>[^\s{]+)/g;

export { validateScreenName } from "../util/screens.ts";

export function createInvalidScreenRule(ds: LintDesignSystem | null) {
  return defineRule({
    query: ast("JS_STRING_LITERAL_EXPRESSION", "JS_TEMPLATE_EXPRESSION"),
    run(node) {
      if (!ds) return;
      const region = staticStringRegion(node);
      if (!region) return;

      type Hit = { message: string; start: number; end: number; suggestion?: string };
      const hits: Hit[] = [];
      for (const match of findAll(PATTERN, region.text)) {
        const screen = match.groups?.screen;
        if (screen == null) continue;
        const result = validateScreenName(screen, ds.screens);
        if (!result) continue;
        const localEnd = match.index + match[0].length;
        const localStart = localEnd - screen.length;
        hits.push({ message: result.message, start: localStart, end: localEnd, suggestion: result.suggestion });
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
                `Replace '${region.text.slice(hit.start, hit.end)}' with '${hit.suggestion}'.`,
                "unsafe",
              )
            : undefined;
        registerDiagnostic(node, "error", hit.message, fix);
      }
    },
  });
}
