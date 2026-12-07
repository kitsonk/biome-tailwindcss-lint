/**
 * Find theme/--theme/config helper calls and their first-arg path ranges in CSS text.
 * Helper-call extraction (v4-relevant subset).
 */

import { findAll } from "./findAll.ts";

export type ThemeHelperHit = {
  helper: "theme" | "config";
  path: string;
  /** Absolute offsets within `text` covering the path argument (no quotes). */
  pathRange: [number, number];
};

const HELPER_RE = /(?:\b|(?<=[\s\W]))(?<![-$%#.])(?<helper>config|theme|--theme|var)\(/g;

const COMMA = 0x2c;
const SLASH = 0x2f;
const BACKSLASH = 0x5c;
const OPEN_PAREN = 0x28;
const CLOSE_PAREN = 0x29;
const DOUBLE_QUOTE = 0x22;
const SINGLE_QUOTE = 0x27;

function isInsideImportOptions(text: string, matchIndex: number): boolean {
  for (let i = matchIndex - 1; i >= 0; i--) {
    const char = text[i];
    if (char === "\n") break;
    if (char === ";") break;
    if (char === "(") break;
    if (char === ")") break;
    if (text.startsWith("@import", i)) return true;
  }
  return false;
}

/**
 * Extract theme/config helper path spans from a CSS string.
 * Skips `var(…)` and helpers inside `@import` option lists.
 */
export function findThemeHelpers(text: string): ThemeHelperHit[] {
  const matches = findAll(HELPER_RE, text).filter((m) => !isInsideImportOptions(text, m.index));
  const hits: ThemeHelperHit[] = [];
  const len = text.length;

  for (const match of matches) {
    const helperRaw = match.groups?.helper;
    if (helperRaw === "var") continue;

    let helper: "theme" | "config";
    if (helperRaw === "theme" || helperRaw === "--theme") {
      helper = "theme";
    } else if (helperRaw === "config") {
      helper = "config";
    } else {
      continue;
    }

    const argsStart = match.index + match[0].length;
    let argsEnd: number | null = null;
    let pathStart = argsStart;
    let pathEnd: number | null = null;
    let depth = 1;

    for (let idx = argsStart; idx < len; idx++) {
      const char = text.charCodeAt(idx);

      if (char === BACKSLASH) {
        idx += 1;
        continue;
      }

      if (char === SINGLE_QUOTE || char === DOUBLE_QUOTE) {
        while (++idx < len) {
          const nextChar = text.charCodeAt(idx);
          if (nextChar === BACKSLASH) {
            idx += 1;
            continue;
          }
          if (nextChar === char) break;
        }
        continue;
      }

      if (char === OPEN_PAREN) {
        depth += 1;
      } else if (char === CLOSE_PAREN) {
        depth -= 1;
        if (depth === 0) {
          pathEnd ??= idx;
          argsEnd = idx;
          break;
        }
      } else if (char === COMMA && depth === 1) {
        pathEnd ??= idx;
      }
    }

    if (argsEnd === null || pathEnd === null) continue;

    let path = text.slice(pathStart, pathEnd);

    // Skip leading/trailing whitespace
    const leadWs = path.match(/^\s+/)?.[0].length ?? 0;
    const trailWs = path.match(/\s+$/)?.[0].length ?? 0;
    pathStart += leadWs;
    pathEnd -= trailWs;
    path = text.slice(pathStart, pathEnd);

    // Skip leading/trailing quotes (balanced)
    const quoteStart = path.match(/^['"]+/)?.[0].length ?? 0;
    const quoteEnd = path.match(/['"]+$/)?.[0].length ?? 0;
    if (quoteStart && quoteEnd) {
      pathStart += quoteStart;
      pathEnd -= quoteEnd;
      path = text.slice(pathStart, pathEnd);
    }

    // Clip at top-level `/` (theme default value)
    depth = 1;
    for (let idx = pathStart; idx < pathEnd; idx++) {
      const char = text.charCodeAt(idx);
      if (char === BACKSLASH) {
        idx += 1;
      } else if (char === OPEN_PAREN) {
        depth += 1;
      } else if (char === CLOSE_PAREN) {
        depth -= 1;
      } else if (char === SLASH && depth === 1) {
        pathEnd = idx;
        break;
      }
    }
    path = text.slice(pathStart, pathEnd);

    // Whitespace after slash clip
    const lead2 = path.match(/^\s+/)?.[0].length ?? 0;
    const trail2 = path.match(/\s+$/)?.[0].length ?? 0;
    pathStart += lead2;
    pathEnd -= trail2;
    path = text.slice(pathStart, pathEnd);

    // Quotes again after slash clip
    const qs2 = path.match(/^['"]+/)?.[0].length ?? 0;
    const qe2 = path.match(/['"]+$/)?.[0].length ?? 0;
    if (qs2 && qe2) {
      pathStart += qs2;
      pathEnd -= qe2;
      path = text.slice(pathStart, pathEnd);
    }

    // --theme(…) optional " inline" suffix
    if (path.endsWith(" inline") && helperRaw === "--theme") {
      path = path.slice(0, -7);
      pathEnd -= 7;
    }

    if (!path) continue;

    hits.push({ helper, path, pathRange: [pathStart, pathEnd] });
  }

  return hits;
}
