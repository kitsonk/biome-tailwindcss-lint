import { createCssConflictRule } from "../src/rules/cssConflict.ts";
import { stockDs } from "../src/stock.ts";

export const cssConflict = createCssConflictRule(stockDs);
