import { createUsedBlocklistedClassRuleFromDs } from "../src/rules/usedBlocklistedClass.ts";
import { stockDs } from "../src/stock.ts";

export const usedBlocklistedClass = createUsedBlocklistedClassRuleFromDs(stockDs);
