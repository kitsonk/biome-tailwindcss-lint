import { createSuggestCanonicalClassesRule } from "../src/rules/suggestCanonicalClasses.ts";
import { stockDs } from "../src/stock.ts";

export const suggestCanonicalClasses = createSuggestCanonicalClassesRule(stockDs);
