import { type LintDesignSystem, loadDesignSystemFromCss } from "./designSystem.ts";
import { STOCK_CSS } from "./stockCss.gen.ts";

/** Stock theme design system; `null` if loading failed (rules then no-op). */
export const stockDs: LintDesignSystem | null = await loadDesignSystemFromCss(STOCK_CSS, "<stock>").catch(() => null);
