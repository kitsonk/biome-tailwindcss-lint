import { createInvalidSourceDirectiveRule } from "../src/rules/invalidSourceDirective.ts";
import { stockDs } from "../src/stock.ts";

export const invalidSourceDirective = createInvalidSourceDirectiveRule(stockDs);
