import { createInvalidTailwindDirectiveRule } from "../src/rules/invalidTailwindDirective.ts";
import { stockDs } from "../src/stock.ts";

export const invalidTailwindDirective = createInvalidTailwindDirectiveRule(stockDs);
