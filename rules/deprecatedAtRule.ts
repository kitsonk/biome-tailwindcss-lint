import { createDeprecatedAtRuleRule } from "../src/rules/deprecatedAtRule.ts";
import { stockDs } from "../src/stock.ts";

export const deprecatedAtRule = createDeprecatedAtRuleRule(stockDs);
