import { ast, defineRule, registerDiagnostic } from "@biomejs/runtime/plugin";
import type { LintDesignSystem } from "../designSystem.ts";
import { classListSource, classTokensFromSource } from "../util/classLists.ts";

/**
 *
 * Flags JSX class tokens that appear in DesignSystem.invalidCandidates
 * (e.g. from `@source not inline("…")` in project CSS).
 */

export function createUsedBlocklistedClassRule(getList: () => ReadonlySet<string>) {
  return defineRule({
    query: ast("JSX_ATTRIBUTE"),
    run(node) {
      const blocklist = getList();
      if (blocklist.size === 0) return;
      const source = classListSource(node);
      if (!source) return;
      for (const { className } of classTokensFromSource(source)) {
        if (!blocklist.has(className)) continue;
        registerDiagnostic(
          source.node,
          "error",
          `The class "${className}" will not be generated as it has been blocklisted`,
        );
      }
    },
  });
}

export function createUsedBlocklistedClassRuleFromDs(ds: LintDesignSystem | null) {
  return createUsedBlocklistedClassRule(() => ds?.invalidCandidates ?? new Set());
}
