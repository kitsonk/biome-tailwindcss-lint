# @kitsonk/biome-tailwindcss-lint

Biome plugin of Tailwind CSS v4 lint rules.

Validates Tailwind-specific CSS in JS/TS strings and JSX class lists
(`class` / `className`) against a Tailwind v4 design system.

## Install

Requires **Biome ≥ 2.6** (manifest support) and Node ≥ 26 for the gen CLI.

The Tailwind compiler runtime is vendored at `src/vendor/tailwindcss/`;
the checked-in copy is tailwindcss@4.3.5 (resolved from the `^4.1.15` range;
re-run `pnpm gen:vendor` after upgrading the dependency).

```sh
pnpm dlx jsr add @kitsonk/biome-tailwindcss-lint
```

## Stock theme (fastest path)

`biome.json`:

```jsonc
{
  "plugins": ["@kitsonk/biome-tailwindcss-lint/presets/recommended"]
}
```

All 8 rules run against the stock Tailwind theme. To scope which files the
rules scan, use `includes` in your config as usual — the rules only visit
string/template literals and JSX attributes, so they never fire on other
content.

Prefer individual rules? List them instead:

```jsonc
{
  "plugins": ["@kitsonk/biome-tailwindcss-lint/cssConflict"]
}
```

## Custom project theme (gen CLI)

The stock rules only know the stock theme. To bind the rules to **your**
project CSS, run the gen CLI:

```sh
# Via the bin (installed with the package):
biome-tailwindcss-lint-gen --css app.css --out ./biome-tailwindcss-lint.gen.ts

# Direct invocation (works from a source checkout on Node 26, no build):
node node_modules/@kitsonk/biome-tailwindcss-lint/cli/gen.ts \
  --css app.css --out ./biome-tailwindcss-lint.gen.ts
```

- `--css <path>` — your Tailwind CSS entry (skips discovery).
- `--out <path>` — generated entry path (default `./biome-tailwindcss-lint.gen.ts`).
- Without `--css`, discovery searches well-known locations, then a shallow
  walk (depth ≤ 3); `BIOME_TAILWINDCSS_LINT_CSS` overrides it.

The generated file embeds your CSS with `@import` chains fully inlined, then:
the import is a `./`-relative path through the project's `node_modules` install
(stable across reinstalls; Biome resolves plugin-file imports without node_modules
lookup, so a bare specifier would fail to load).

```ts
// biome-tailwindcss-lint.gen.ts (generated — do not edit)
import { createRules, loadDesignSystemFromCss } from "./node_modules/@kitsonk/biome-tailwindcss-lint/mod.ts";
const CSS = "…";
const rules = createRules(await loadDesignSystemFromCss(CSS, "<project dir>"));
export const invalidConfigPath = rules.invalidConfigPath;
// … all 8 rules
```

Point the plugin at it:

```jsonc
{
  "plugins": ["./biome-tailwindcss-lint.gen.ts"]
}
```

The rule names are identical to the manifest path, so suppression comments
work the same either way. **Re-run the gen CLI** whenever your CSS entry
changes.

## Rules

All 8 rules report severity `error`, so `biome lint` fails on any finding.

| Rule                       | What it flags                                                                    | Fix                                                      |
| -------------------------- | -------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `cssConflict`              | two classes in one list applying identical CSS properties under the same context | —                                                        |
| `suggestCanonicalClasses`  | classes writable in a shorter canonical form (`mt-[16px]` → `mt-4`)              | safe                                                     |
| `usedBlocklistedClass`     | classes in `invalidCandidates` (e.g. `@source not inline("…")`)                  | —                                                        |
| `deprecatedAtRule`         | `@variant name (selector);` → `@custom-variant`                                  | safe                                                     |
| `invalidConfigPath`        | `theme()` / `--theme()` / `config()` paths missing from the theme                | unsafe (when a suggestion exists)                        |
| `invalidScreen`            | `@screen <name>` missing from theme breakpoints                                  | unsafe (when a suggestion exists)                        |
| `invalidSourceDirective`   | malformed `source(…)` / `@source` forms                                          | —                                                        |
| `invalidTailwindDirective` | `@tailwind base` etc. removed in v4                                              | unsafe (`components`/`screens`/`variants` → `utilities`) |

## Suppressing a finding

```ts
// biome-ignore lint/plugin/<ruleName>: reason
```

e.g. `// biome-ignore lint/plugin/suggestCanonicalClasses: intentional arbitrary value`.

## Platform notes

- Diagnostics highlight the **whole string/attribute literal** (quotes
  included), not the inner match — Biome's `registerDiagnostic` accepts
  nodes/tokens only. Messages always name the offending token.
- Fixes rewrite the whole literal in one edit; a literal with several
  findings gets one `--write` fixing all of them. Fixes from different rules
  on the same literal converge on re-running `--write`.
- `suggestCanonicalClasses` assumes the default 16px root font size.
- `@config` / `@plugin` directives in project CSS are not resolved by the
  gen CLI loader (`@import` chains only).
