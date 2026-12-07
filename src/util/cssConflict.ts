/**
 * CSS conflict detection (v4) — class details + conflict pairs.
 */

import type { LintDesignSystem, TwAstNode, TwAstRoot } from "../designSystem.ts";
import type { ClassToken } from "./classLists.ts";

export type RuleEntry = {
  properties: string[];
  context: string[];
};

type ClassDetails = Record<string, RuleEntry[]>;

/** `['a']` → `a`; `['a','b']` → `a and b`; more → commas + and. */
export function joinWithAnd(strings: string[]): string {
  return strings.reduce((acc, cur, i) => {
    if (i === 0) return cur;
    if (strings.length > 1 && i === strings.length - 1) return `${acc} and ${cur}`;
    return `${acc}, ${cur}`;
  }, "");
}

export function equal<T>(a: T[], b: T[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/** Escape a class name for use in a CSS selector (CSS.escape-ish). */
export function cssEscapeClass(value: string): string {
  return value.replaceAll(/([^a-zA-Z0-9_-])/g, "\\$&");
}

function walkTwAst(
  nodes: TwAstNode[] | null | undefined,
  ancestors: TwAstNode[],
  visit: (node: TwAstNode, path: TwAstNode[]) => void,
): void {
  if (!nodes) return;
  for (const node of nodes) {
    visit(node, ancestors);
    if (node.nodes && node.nodes.length > 0) {
      walkTwAst(node.nodes, [...ancestors, node], visit);
    }
  }
}

/**
 * For each class name, list of (properties + selector context) rule buckets.
 * Build rule buckets per class using `candidatesToAst`.
 */
export function recordClassDetails(ds: LintDesignSystem, classNames: string[]): ClassDetails {
  const groups: ClassDetails = {};
  if (classNames.length === 0) return groups;

  const roots: TwAstRoot[] = ds.candidatesToAst(classNames);

  for (let idx = 0; idx < classNames.length; idx++) {
    const className = classNames[idx] ?? "";
    const root = roots[idx] ?? [];
    const classSelector = `.${cssEscapeClass(className)}`;

    walkTwAst(root, [], (node, path) => {
      if (node.kind !== "rule" && node.kind !== "at-rule") return;

      const properties: string[] = [];
      for (const child of node.nodes ?? []) {
        if (child.kind !== "declaration" || !child.property) continue;
        properties.push(child.property);
      }
      if (properties.length === 0) return;

      const fullPath = [...path, node];
      groups[className] ??= [];
      groups[className].push({
        properties,
        context: fullPath
          .map((n) => {
            if (n.kind === "rule" && n.selector != null) {
              return n.selector.replaceAll(classSelector, "&");
            }
            if (n.kind === "at-rule") {
              return `${n.name ?? ""} ${n.params ?? ""}`.trim();
            }
            return "";
          })
          .filter((selector) => selector !== "" && selector !== "&"),
      });
    });
  }

  return groups;
}

/**
 * Yield each class token that conflicts with others in the same list.
 * Yield class tokens that conflict with each other.
 */
export function* findConflicts(classes: ClassToken[], groups: ClassDetails): Generator<[ClassToken, ClassToken[]]> {
  for (const classToken of classes) {
    const entries = groups[classToken.className] ?? [];
    const conflicting: ClassToken[] = [];

    for (const other of classes) {
      if (classToken === other) continue;

      const otherEntries = groups[other.className] ?? [];
      if (entries.length !== otherEntries.length) continue;

      let hasConflict = false;

      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i] ?? { properties: [], context: [] };
        const otherEntry = otherEntries[i] ?? { properties: [], context: [] };

        if (entry.properties.length !== otherEntry.properties.length) {
          hasConflict = false;
          break;
        }
        if (entry.context.length !== otherEntry.context.length) {
          hasConflict = false;
          break;
        }
        if (!equal(entry.properties, otherEntry.properties)) {
          hasConflict = false;
          break;
        }
        if (!equal(entry.context, otherEntry.context)) {
          hasConflict = false;
          break;
        }
        if (entry.properties.length === 0 && otherEntry.properties.length === 0) {
          continue;
        }
        hasConflict = true;
      }

      if (!hasConflict) continue;
      conflicting.push(other);
    }

    if (conflicting.length === 0) continue;
    yield [classToken, conflicting];
  }
}

export function formatCssConflictMessage(className: string, otherClassNames: string[]): string {
  return `'${className}' applies the same CSS properties as ${joinWithAnd(otherClassNames.map((n) => `'${n}'`))}.`;
}
