import { createInvalidScreenRule } from "../src/rules/invalidScreen.ts";
import { stockDs } from "../src/stock.ts";

export const invalidScreen = createInvalidScreenRule(stockDs);
