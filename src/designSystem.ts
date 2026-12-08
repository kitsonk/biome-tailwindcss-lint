/**
 * Tailwind v4 DesignSystem for lint rules.
 *
 * Loaded by Biome at lint time, so this file must only use relative imports
 * plus the `@biomejs/runtime/plugin` builtin. Runtime comes from the vendored
 * copy of tailwindcss under `./vendor/tailwindcss/` (bare specifiers do not
 * resolve from plugin modules).
 */

import { __unstable__loadDesignSystem } from "./vendor/tailwindcss/lib.mjs";

// Boa (Biome's plugin runtime) has no `structuredClone`; tailwindcss uses it
// when resolving dotted theme paths (`colors.red.900`). The values cloned are
// plain JSON-shaped AST objects, so a JSON round-trip is faithful.
// shortcut: values with non-JSON members (functions, undefined, cycles) would
// not round-trip; upgrade to a full clone if tailwindcss starts storing those.
{
  const g = globalThis as Record<string, unknown>;
  if (typeof g.structuredClone !== "function") {
    g.structuredClone = (value: unknown) => JSON.parse(JSON.stringify(value));
  }
}

/** Surface used by lint rules. */
export type LintDesignSystem = {
  canonicalizeCandidates: (candidates: string[], options?: { rem?: number }) => string[];
  invalidCandidates: ReadonlySet<string>;
  /** Official TW AST roots per class (empty root = unknown / no CSS). */
  candidatesToAst: (classes: string[]) => TwAstRoot[];
  /** Breakpoint names from `--breakpoint-*` theme keys (e.g. `sm`, `md`). */
  screens: readonly string[];
  /** Resolve a theme path (`colors.red.500` or `--color-red-500`). */
  resolveThemeValue: (path: string) => string | undefined;
  /** All theme keys from `theme.entries()` (typically `--*`). */
  themeKeys: readonly string[];
};

/** Minimal TW native AST node fields used by cssConflict. */
export type TwAstNode = {
  kind: string;
  selector?: string;
  name?: string;
  params?: string;
  nodes?: TwAstNode[] | null;
  property?: string;
};

/** Official TW AST roots for a class list (empty root = unknown / no CSS). */
export type TwAstRoot = TwAstNode[];

const BREAKPOINT_RE = /^--breakpoint-(.+)$/;

/** Derive `@screen` names from DesignSystem theme `--breakpoint-*` keys. */
export function screensFromThemeEntries(entries: Iterable<[string, unknown]>): string[] {
  const names: string[] = [];
  for (const [key] of entries) {
    const m = BREAKPOINT_RE.exec(key);
    if (m?.[1]) names.push(m[1]);
  }
  return names;
}

function wrapDesignSystem(ds: {
  canonicalizeCandidates?: LintDesignSystem["canonicalizeCandidates"];
  candidatesToAst?: LintDesignSystem["candidatesToAst"];
  resolveThemeValue?: (path: string, forceInline?: boolean) => string | undefined;
  invalidCandidates?: Set<string>;
  theme?: { entries: () => Iterable<[string, unknown]> };
}): LintDesignSystem {
  if (typeof ds.canonicalizeCandidates !== "function") {
    throw new Error("tailwindcss DesignSystem missing canonicalizeCandidates (need tailwindcss >= 4.1.15)");
  }
  if (typeof ds.candidatesToAst !== "function") {
    throw new Error("tailwindcss DesignSystem missing candidatesToAst (need a recent tailwindcss 4.x)");
  }
  if (typeof ds.resolveThemeValue !== "function") {
    throw new Error("tailwindcss DesignSystem missing resolveThemeValue");
  }
  const themeEntries = ds.theme?.entries ? [...ds.theme.entries()] : [];
  const screens = screensFromThemeEntries(themeEntries);
  const themeKeys = themeEntries.map(([key]) => key);
  return {
    canonicalizeCandidates: ds.canonicalizeCandidates.bind(ds),
    candidatesToAst: ds.candidatesToAst.bind(ds),
    resolveThemeValue: (path: string) => ds.resolveThemeValue?.(path) ?? undefined,
    invalidCandidates: ds.invalidCandidates ?? new Set(),
    screens,
    themeKeys,
  };
}

const noopPluginHandler = () => {};
// Stub for JS plugins/configs (`@plugin`/`@config`): the compiler hard-fails
// without a `loadModule`, but the lint rules only need the theme, so plugin
// modules are neutered. The stub must be callable and carry
// `__isOptionsFunction` (plugins with an options block are invoked with their
// options) plus a `handler` (no-options plugins are consumed as `{ handler }`).
const stubPlugin = Object.assign(() => ({ handler: noopPluginHandler }), {
  handler: noopPluginHandler,
  __isOptionsFunction: true,
});

/** Load a DesignSystem from CSS text (`baseDir` for relative @import resolution). */
export async function loadDesignSystemFromCss(css: string, baseDir: string): Promise<LintDesignSystem> {
  const load = (text: string) =>
    __unstable__loadDesignSystem(text, {
      base: baseDir,
      // Callers pass self-contained CSS (stock index.css or gen-CLI-inlined
      // project CSS); on any unresolved import, yield no content
      // (missing-file fallback).
      loadStylesheet: async (id: string) => ({ path: id, base: baseDir, content: "" }),
      loadModule: async (id: string, base: string, resourceHint: "plugin" | "config") => ({
        path: id,
        base,
        module: resourceHint === "config" ? {} : stubPlugin,
      }),
    });
  try {
    return wrapDesignSystem(await load(css));
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    // `@apply` of a plugin-contributed utility (e.g. daisyUI's
    // `text-base-content/70`) throws at compile time because `loadModule`
    // stubs plugins. The rules only need the theme, so retry once with every
    // `@apply` statement replaced by an inert declaration. A placeholder
    // (not mere deletion) keeps `@utility { @apply ...; }`-only bodies
    // non-empty, which the compiler otherwise rejects.
    // shortcut: the regex stops at the first `;` or brace in the @apply
    // params, so arbitrary values containing those characters (e.g. a
    // `bg-[url(data:...;base64,...)]`) may survive unstripped and rethrow the
    // original error; upgrade to a scanner only if a fixture breaks this.
    if (!/Cannot apply (unknown )?utility class/.test(message)) throw e;
    const stripped = css.replace(/@apply\s+[^;{}]*;?/g, "--biome-tw-stripped-apply: initial;");
    if (stripped === css) throw e;
    try {
      return wrapDesignSystem(await load(stripped));
    } catch {
      throw e;
    }
  }
}
