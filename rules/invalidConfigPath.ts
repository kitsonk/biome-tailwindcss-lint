import { createInvalidConfigPathRule } from "../src/rules/invalidConfigPath.ts";
import { stockDs } from "../src/stock.ts";

export const invalidConfigPath = createInvalidConfigPathRule(stockDs);
