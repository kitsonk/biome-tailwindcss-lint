import { ast, defineRule, registerDiagnostic } from "@biomejs/runtime/plugin";
import type { LintDesignSystem } from "../designSystem.ts";
import { staticStringRegion } from "../util/cssStrings.ts";
import { findAll } from "../util/findAll.ts";

/**
 *
 * Flags invalid Tailwind v4 `source(…)` / `@source` forms in JS/TS string CSS.
 * Pure regex; no DesignSystem.
 */

// Boundary includes quotes/backticks so matches work inside string wrappers.
// @import … source('…')
// @tailwind utilities source('…')
const BOUNDARY = "(?:[\\s\"'`]|^)";
const SOURCE_VALUE = "'[^']*'?|\"[^\"]*\"?|[a-z]*|\\)|;";
const PATTERN_IMPORT_SOURCE = new RegExp(
  `${BOUNDARY}@(?<directive>(?:import|reference))\\s*(?<path>'[^']*'|"[^"]*")\\s*(layer\\([^)]+\\)\\s*)?source\\((?<source>${SOURCE_VALUE})`,
  "dg",
);
const PATTERN_UTIL_SOURCE = new RegExp(
  `${BOUNDARY}@(?<directive>tailwind)\\s+(?<layer>\\S+)\\s+source\\((?<source>${SOURCE_VALUE})`,
  "dg",
);

// @source …
const PATTERN_AT_SOURCE = new RegExp(
  `${BOUNDARY}@(?<directive>source)\\s*(?<not>not)?\\s*(?<source>'[^']*'?|"[^"]*"?|[a-z]*(?:\\([^)]+\\))?|\\)|;)`,
  "dg",
);

const HAS_DRIVE_LETTER = /^[A-Z]:/;

type IndexedMatch = RegExpExecArray & {
  groups: { [key: string]: string | undefined };
  indices: {
    groups: { [key: string]: [number, number] | undefined };
  };
};

function hasIndices(match: RegExpExecArray): match is IndexedMatch {
  return (
    "indices" in match &&
    match.indices != null &&
    typeof match.indices === "object" &&
    "groups" in (match.indices as object)
  );
}

/** Message for one regex match, or null if valid. */
export function diagnoseSourceMatch(match: RegExpExecArray): string | null {
  if (!hasIndices(match) || !match.groups) return null;

  const directive = match.groups.directive ?? "";
  let source = match.groups.source?.trim() ?? "";
  const rawSource = source;
  let isQuoted = false;

  if (source.startsWith("'")) {
    source = source.slice(1);
    isQuoted = true;
  } else if (source.startsWith('"')) {
    source = source.slice(1);
    isQuoted = true;
  }

  if (source.endsWith("'")) {
    source = source.slice(0, -1);
    isQuoted = true;
  } else if (source.endsWith('"')) {
    source = source.slice(0, -1);
    isQuoted = true;
  }

  source = source.trim();

  // empty source()
  if (source === "" || source === ")" || source === ";") {
    return "The source directive requires a path to a directory.";
  }

  // unquoted non-none on @import / @reference / @tailwind
  if (directive !== "source" && source !== "none" && !isQuoted) {
    return `\`source(${source})\` is invalid. Did you mean \`source(none)\`?`;
  }

  // Windows-style paths
  if (source.includes("\\") || HAS_DRIVE_LETTER.test(source)) {
    const display = source.replaceAll("\\\\", "\\");
    return `POSIX-style paths are required with \`source(…)\` but \`${display}\` is a Windows-style path.`;
  }

  // `@source none` is invalid
  if (directive === "source" && source === "none") {
    return "`@source none;` is not valid. Did you mean to use `source(none)` on an `@import`?";
  }

  // `@source inline(…)` is fine
  if (directive === "source" && source.startsWith("inline(")) {
    return null;
  }

  // other unquoted @source
  if (directive === "source" && source !== "none" && !isQuoted) {
    return `\`@source ${rawSource};\` is invalid.`;
  }

  return null;
}

export function createInvalidSourceDirectiveRule(_ds: LintDesignSystem | null) {
  return defineRule({
    query: ast("JS_STRING_LITERAL_EXPRESSION", "JS_TEMPLATE_EXPRESSION"),
    run(node) {
      const region = staticStringRegion(node);
      if (!region) return;

      const matches = [
        ...findAll(PATTERN_IMPORT_SOURCE, region.text),
        ...findAll(PATTERN_UTIL_SOURCE, region.text),
        ...findAll(PATTERN_AT_SOURCE, region.text),
      ];

      for (const match of matches) {
        if (!hasIndices(match)) continue;
        const sourceRange = match.indices.groups?.source;
        if (!sourceRange) continue;
        const message = diagnoseSourceMatch(match);
        if (!message) continue;
        registerDiagnostic(node, "error", message);
      }
    },
  });
}
