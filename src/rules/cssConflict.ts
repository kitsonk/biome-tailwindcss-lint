import { ast, defineRule, registerDiagnostic } from "@biomejs/runtime/plugin";
import type { LintDesignSystem } from "../designSystem.ts";
import { classListSource, classTokensFromSource } from "../util/classLists.ts";
import { findConflicts, formatCssConflictMessage, recordClassDetails } from "../util/cssConflict.ts";

/**
 *
 * Reports when two classes in the same list apply identical CSS properties
 * under the same selector/at-rule context (e.g. `max-w-4xl` vs `max-w-6xl`).
 */

export function createCssConflictRule(ds: LintDesignSystem | null) {
  return defineRule({
    query: ast("JSX_ATTRIBUTE"),
    run(node) {
      if (!ds) return;
      const blocklist = ds.invalidCandidates;
      const source = classListSource(node);
      if (!source) return;

      const tokens = classTokensFromSource(source);
      const live = tokens.filter((t) => !blocklist.has(t.className));
      if (live.length < 2) return;

      const groups = recordClassDetails(
        ds,
        live.map((t) => t.className),
      );

      for (const [token, others] of findConflicts(live, groups)) {
        registerDiagnostic(
          source.node,
          "error",
          formatCssConflictMessage(
            token.className,
            others.map((o) => o.className),
          ),
        );
      }
    },
  });
}
