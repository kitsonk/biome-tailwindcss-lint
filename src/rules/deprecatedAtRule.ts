import { ast, defineRule, registerDiagnostic } from "@biomejs/runtime/plugin";
import type { LintDesignSystem } from "../designSystem.ts";
import { staticStringRegion } from "../util/cssStrings.ts";
import { findAll } from "../util/findAll.ts";
import { replaceLiteralFix } from "../util/fix.ts";

/**
 *
 * Flags the old custom-variant definition form:
 * `@variant name (selector);` → use `@custom-variant` instead.
 */

/** Match definition form (semicolon). Block form `@variant name { ... }` is not flagged. */
const PATTERN = /(?:[\s"'`]|^)@variant\s+[-_a-zA-Z0-9]+\s+\([^;{}]+\)\s*;/g;

const AT_VARIANT = "@variant";
const AT_CUSTOM_VARIANT = "@custom-variant";

const MESSAGE = "`@variant` is deprecated for defining custom variants. Use `@custom-variant` instead.";

export function createDeprecatedAtRuleRule(_ds: LintDesignSystem | null) {
  return defineRule({
    query: ast("JS_STRING_LITERAL_EXPRESSION", "JS_TEMPLATE_EXPRESSION"),
    run(node) {
      const region = staticStringRegion(node);
      if (!region) return;

      const spans: [number, number][] = [];
      for (const match of findAll(PATTERN, region.text)) {
        const localAt = match.index + match[0].indexOf(AT_VARIANT);
        spans.push([localAt, localAt + AT_VARIANT.length]);
      }
      if (spans.length === 0) return;

      // shortcut: fixes from different rules on the same literal may each
      // rewrite it; re-run --write to converge, upgrade if Biome gains
      // sub-token edits.
      let newText = region.text;
      for (const [start, end] of [...spans].sort((a, b) => b[0] - a[0])) {
        newText = newText.slice(0, start) + AT_CUSTOM_VARIANT + newText.slice(end);
      }

      for (const _ of spans) {
        const fix = region.contentToken
          ? replaceLiteralFix(
              node,
              region.contentToken,
              newText,
              `Replace ${AT_VARIANT} with ${AT_CUSTOM_VARIANT}.`,
              "safe",
            )
          : undefined;
        registerDiagnostic(node, "error", MESSAGE, fix);
      }
    },
  });
}
