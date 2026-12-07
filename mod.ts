/**
 * Biome plugin of Tailwind CSS v4 lint rules.
 *
 * Built-in (manifest) mode needs no imports: add the recommended preset to
 * your `biome.json` and every rule runs against the stock theme:
 *
 * ```jsonc
 * {
 *   "plugins": ["@kitsonk/biome-tailwindcss-lint/presets/recommended"]
 * }
 * ```
 *
 * For a custom project theme, generate an entry with the gen CLI and point
 * `plugins` at the generated file instead. It resolves your project CSS to
 * a self-contained literal and rebuilds the rules against it:
 *
 * ```ts
 * // biome-tailwindcss-lint.gen.ts (generated — do not edit)
 * import { createRules, loadDesignSystemFromCss } from "@kitsonk/biome-tailwindcss-lint/mod.ts";
 * const CSS = "…";
 * const rules = createRules(await loadDesignSystemFromCss(CSS, "<project dir>"));
 * export const invalidConfigPath = rules.invalidConfigPath;
 * ```
 */

export type { LintDesignSystem } from "./src/designSystem.ts";
export { loadDesignSystemFromCss } from "./src/designSystem.ts";
export type { Rules } from "./src/ruleSet.ts";
export { createRules } from "./src/ruleSet.ts";
