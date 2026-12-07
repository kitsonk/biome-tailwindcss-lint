import type { JsStringLiteralExpression, JsTemplateExpression, JsxAttribute, Rule } from "@biomejs/runtime/plugin";
import type { LintDesignSystem } from "./designSystem.ts";
import { createCssConflictRule } from "./rules/cssConflict.ts";
import { createDeprecatedAtRuleRule } from "./rules/deprecatedAtRule.ts";
import { createInvalidConfigPathRule } from "./rules/invalidConfigPath.ts";
import { createInvalidScreenRule } from "./rules/invalidScreen.ts";
import { createInvalidSourceDirectiveRule } from "./rules/invalidSourceDirective.ts";
import { createInvalidTailwindDirectiveRule } from "./rules/invalidTailwindDirective.ts";
import { createSuggestCanonicalClassesRule } from "./rules/suggestCanonicalClasses.ts";
import { createUsedBlocklistedClassRule } from "./rules/usedBlocklistedClass.ts";

type StringRule = Rule<JsStringLiteralExpression | JsTemplateExpression>;
type AttrRule = Rule<JsxAttribute>;

/** All 8 lint rules built from one design system, keyed by rule name. */
export type Rules = {
  cssConflict: AttrRule;
  deprecatedAtRule: StringRule;
  invalidConfigPath: StringRule;
  invalidScreen: StringRule;
  invalidSourceDirective: StringRule;
  invalidTailwindDirective: StringRule;
  suggestCanonicalClasses: AttrRule;
  usedBlocklistedClass: AttrRule;
};

/** Build all 8 rules from one design system (or `null` for regex-only rules). */
export function createRules(ds: LintDesignSystem | null): Rules {
  return {
    cssConflict: createCssConflictRule(ds),
    deprecatedAtRule: createDeprecatedAtRuleRule(ds),
    invalidConfigPath: createInvalidConfigPathRule(ds),
    invalidScreen: createInvalidScreenRule(ds),
    invalidSourceDirective: createInvalidSourceDirectiveRule(ds),
    invalidTailwindDirective: createInvalidTailwindDirectiveRule(ds),
    suggestCanonicalClasses: createSuggestCanonicalClassesRule(ds),
    usedBlocklistedClass: createUsedBlocklistedClassRule(() => ds?.invalidCandidates ?? new Set()),
  };
}
