/**
 * v4 theme path validation for `theme()` / `--theme()` / `config()` helpers.
 */

import type { LintDesignSystem } from "../designSystem.ts";
import { closest, distance } from "./closest.ts";

export type ThemePathValidation = { isValid: true } | { isValid: false; reason: string; suggestion?: string };

/** Suggestion distance threshold (sift-based; Levenshtein). */
const MAX_DISTANCE = 5;

/**
 * Suggest alternate `--*` theme keys.
 * Only sensible for CSS-variable style paths.
 */
export function suggestAlternativeThemeKeys(path: string, themeKeys: readonly string[]): string[] {
  if (!path.startsWith("--") || themeKeys.length === 0) return [];

  const parts = path.slice(2).split("-");
  parts[0] = `--${parts[0]}`;

  let potentialThemeKey: string | undefined;

  while (parts.length > 1) {
    parts.pop();
    const prefix = parts.join("-");
    const possibleKeys = themeKeys.filter((key) => key.startsWith(prefix));
    if (possibleKeys.length === 0) continue;
    potentialThemeKey = closest(path, possibleKeys);
    break;
  }

  potentialThemeKey ??= closest(path, themeKeys);
  if (!potentialThemeKey) return [];
  return distance(path, potentialThemeKey) <= MAX_DISTANCE ? [potentialThemeKey] : [];
}

export function validateV4ThemePath(ds: LintDesignSystem, path: string): ThemePathValidation {
  const value = ds.resolveThemeValue(path);
  if (value !== undefined && value !== null) {
    return { isValid: true };
  }

  let reason = path.startsWith("--")
    ? `'${path}' does not exist in your theme.`
    : `'${path}' does not exist in your theme config.`;

  let suggestion: string | undefined;
  if (path.startsWith("--")) {
    const suggestions = suggestAlternativeThemeKeys(path, ds.themeKeys);
    if (suggestions.length > 0) {
      suggestion = suggestions[0];
      reason += ` Did you mean '${suggestion}'?`;
    }
  }

  return { isValid: false, reason, suggestion };
}
