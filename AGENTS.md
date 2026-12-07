# Repository Guidelines

Biome plugin with 8 Tailwind CSS v4 lint rules. Validates Tailwind CSS inside JS/TS strings and JSX `class`/`className` lists against a Tailwind v4 design system. Consumers either use the stock-theme preset or run the gen CLI to bind the rules to project CSS.

## Architecture & Data Flow

```
Biome lint ──► rules/<name>.ts ──► src/rules/<name>.ts ──► createRules(ds) ──► defineRule()
                                              │                                 │
                              stockDs (src/stock.ts)                    registerDiagnostic(node, "error", ...)
                                              │
                              loadDesignSystemFromCss(STOCK_CSS) ──► wrapDesignSystem ──► LintDesignSystem
```

- `mod.ts` (JSR `.` export): `createRules`, `loadDesignSystemFromCss`, types `LintDesignSystem`, `Rules`.
- `src/ruleSet.ts`: `createRules(ds: LintDesignSystem | null): Rules` builds all 8 rules from one DS. DS-dependent rules early-return when `ds` is `null`.
- `src/stock.ts`: `export const stockDs = await loadDesignSystemFromCss(STOCK_CSS, "<stock>").catch(() => null)` — top-level await, soft-fail to `null`.
- `src/designSystem.ts`: `LintDesignSystem` (canonicalizeCandidates, invalidCandidates, candidatesToAst, screens, resolveThemeValue, themeKeys), `loadDesignSystemFromCss(css, baseDir)`, `wrapDesignSystem` (validates tailwindcss ≥ 4.1.15 methods, derives `screens` from `--breakpoint-*` keys).
- Two consumption paths: `biome-manifest.json` `presets/recommended` (stock theme, loaded via `rules/*.ts` one-liners that call `create<Name>Rule(stockDs)`), or the generated entry from `cli/gen.ts` (`createRules(await loadDesignSystemFromCss(CSS, dir))`).

Data flow: rule `run(node)` → `staticStringRegion` / `classListSource` → regex/DS analysis → `registerDiagnostic(node, "error", message, fix?)`. Fixes compute one fully-rewritten literal text (all of that rule's matches applied, descending offsets) attached identically to each of the rule's diagnostics, so one `--write` converges.

## Key Directories

- `src/rules/<name>.ts` — 8 rule factories `create<Name>Rule(ds)`. Attribute rules query `ast("JSX_ATTRIBUTE")`; string rules query `ast("JS_STRING_LITERAL_EXPRESSION", "JS_TEMPLATE_EXPRESSION")` and skip dynamic templates.
- `src/util/` — pure logic, no Biome API: `closest` (Levenshtein, tie-break shorter then lexicographic), `findAll`, `themeHelpers` (`findThemeHelpers` returns `pathRange` offsets into the passed text), `themePath` (`validateV4ThemePath`, `MAX_DISTANCE = 5`), `cssConflict` (`recordClassDetails`, `findConflicts` generator), `classLists`, `cssStrings`, `fix` (`replaceLiteralFix`), `screens` (`validateScreenName`).
- `src/vendor/tailwindcss/` — vendored tailwindcss runtime (`lib.mjs`, `chunk-*.mjs`, `lib.d.mts`, `LICENSE`, `VENDOR.txt`). Loaded by relative import only.
- `rules/` — manifest entries: 3-line modules exporting a const whose name matches the manifest key.
- `cli/` — Node-only: `gen.ts` (gen CLI) + `cssDiscovery.ts` (discovery + `@import` inlining). Never imported by plugin modules.
- `scripts/` — maintainer scripts (`gen-vendor`, `gen-stock-css`); not published.
- `tests/` — `helpers/runBiome.ts` harness, `tests/rules/` per-rule files, `tests/{designSystem,discovery,util}.test.ts`, `tests/e2e/`.

## Development Commands

- `pnpm install` — no build step; Node 26 type-stripping runs TS directly (keep TS erasable: no `enum`, `namespace`, parameter properties).
- `pnpm check` — `biome check . && tsc --noEmit` gate.
- `pnpm test` — `vitest run` (all 68 tests, ~7 min due to Boa slowness).
- `pnpm gen:vendor` / `pnpm gen:stock` — re-run both after any `tailwindcss` dep upgrade so `src/vendor/` and `src/stockCss.gen.ts` stay in sync.
- `node scripts/gen-vendor.ts`, `node scripts/gen-stock-css.ts` — equivalent direct invocations.
- Gen CLI: `node node_modules/@kitsonk/biome-tailwindcss-lint/cli/gen.js --css app.css --out ./biome-tailwindcss-lint.gen.ts` (or the `bin` name `biome-tailwindcss-lint-gen`).
- Publish check (external, not in scripts): `pnpm dlx jsr publish --dry-run`.

## Code Conventions & Common Patterns

- **Boa module rule (load-bearing):** every lint-time file (`mod.ts`, `src/`, `rules/`) uses **relative imports only** (explicit `.ts` extensions) plus the `@biomejs/runtime/plugin` builtin. Bare specifiers fail silently at lint time — the module loads but its rules produce no diagnostics. Type-only imports from npm packages are erased and safe.
- **Rule shape:** `defineRule({ query: ast(...), run(node) { … } })`. Severity is always `"error"` (never warning). All 8 rules report `error` so `biome lint` fails on findings.
- **Diagnostics span whole literals** (platform constraint: nodes/tokens only). Messages name the offending token/class precisely. Do not add sub-token-span logic; instead compute literal-relative offsets with the util functions.
- **Fixes:** build with `replaceLiteralFix(node, token, newText, message, kind)` from `src/util/fix.ts` — `createMutation` + `factory.token(token.kind, newText)`. Kinds: `safe` (suggestCanonicalClasses, deprecatedAtRule), `unsafe` (invalidConfigPath, invalidScreen, invalidTailwindDirective). cssConflict, usedBlocklistedClass, invalidSourceDirective have no fix.
- **Token text facts:** `JS_STRING_LITERAL_EXPRESSION`/`JSX_STRING` `valueToken` **includes quotes** (`contentStart: 1`, body is `slice(1, -1)`); static `JS_TEMPLATE_EXPRESSION` chunk tokens **exclude backticks** (`contentStart: 0`). Static template = no `JS_TEMPLATE_ELEMENT` child.
- **Offsets are literal-relative** everywhere (e.g. `findThemeHelpers` returns `pathRange` into the passed text). Shift them only when reconstructing the full literal for a fix.
- **Factory DI seam:** rules are built by `create<Name>Rule(ds)`; `createUsedBlocklistedClassRule(getList)` and `createRules` wiring are the injection points for tests and the gen CLI. Do not add module-level singletons (`getDesignSystem()` was deliberately dropped).

## Important Files

- `biome-manifest.json` — version 1 manifest; `plugins.rules` maps each rule name to `./rules/<name>.ts`; `presets.recommended` lists all 8.
- `src/designSystem.ts` — Boa-safe DS layer; contains the `structuredClone` JSON polyfill (`shortcut:` comment — Boa lacks it, Tailwind needs it for dotted theme paths).
- `src/stockCss.gen.ts` — generated (`STOCK_CSS`); excluded from Biome via `biome.json` `!**/*.gen.ts`.
- `mod.ts` — public programmatic entry (`createRules`, `loadDesignSystemFromCss`, types).
- `jsr.json` — JSR name/version, exports `.` → `./mod.ts`, `./gen` → `./cli/gen.ts`, publish include/exclude.
- `package.json` — scripts, `bin`, deps: `@biomejs/runtime ^2.6.10`, `tailwindcss ^4.1.15` (resolved 4.3.5).
- `tsconfig.json` — `strict`, `noEmit`, `target: es2022`, `module/moduleResolution: nodenext`, `allowImportingTsExtensions`.
- `biome.json` — `lineWidth: 120`, space indent 2, `files.includes: ["**", "!src/vendor", "!**/*.gen.ts"]`, no `linter` block (recommended default).
- `cli/gen.ts` + `cli/cssDiscovery.ts` — gen CLI and discovery; `CSS_ENV = "BIOME_TAILWINDCSS_LINT_CSS"`.

## Runtime/Tooling Preferences

- Runtime: **Node 26** (type-stripping executes `.ts` directly; no build step). Package manager: **pnpm 12**. Consumers need **Biome ≥ 2.6**.
- Tooling: Biome 2.x for format/lint, `tsc --noEmit` for types, Vitest 5 for tests, JSR for publishing.
- Tailwind is imported **only** via the vendored relative path (`./vendor/tailwindcss/lib.mjs`); the npm `tailwindcss` package is types + vendor source.
- Boa is much slower than Node (~40 s for a first `canonicalizeCandidates` on dynamic candidates, ~0 ms after JIT warmup). `vitest.config.ts` serializes with `pool: "forks", maxWorkers: 1`.

## Testing & QA

- Run: `pnpm test` (full suite ~7 min), or scoped subsets e.g. `pnpm exec vitest run tests/rules/deprecatedAtRule.test.ts`.
- Harness: `tests/helpers/runBiome.ts` — `runLint(files, { plugins?, extraArgs?, symlinkPackage?, env?, unsafe? })` spawns the devDep Biome binary in a temp project (`--only=plugin`), parses markup diagnostics; `runLintFixed` re-runs with `--write`/`--write --unsafe` and returns rewritten file contents.
- Assertions are **message-only** plus rewritten-file text; no test asserts file line/col (whole-literal spans are the platform norm). Scope assertions by message prefix where multiple rules can fire on one fixture (e.g. `d.message.startsWith("The class")`).
- **Unit-test import rule:** tests import `src/util/*`, `src/designSystem.ts`, `src/stockCss.gen.ts`, `cli/cssDiscovery.ts` — never `src/rules/*` or `rules/*` (importing `src/rules/*` pulls in `@biomejs/runtime/plugin`, which throws under plain Node).
- Boa-mirror tests that trigger `canonicalizeCandidates` carry explicit 240 s per-test timeouts (`tests/rules/suggestCanonicalClasses.test.ts`, `invalidConfigPath`, `invalidScreen`, one cssConflict case, `tests/e2e/manifest.test.ts`); gen e2e uses 120 s. Keep single-fork serialization.
- E2E: `tests/e2e/manifest.test.ts` (symlinked package + `presets/recommended`), `tests/e2e/gen.test.ts` (custom theme + blocklist via the generated entry).
- `pnpm check` must be clean before finishing any change; `pnpm test` verdicts come from a full `vitest run`, not single-file runs.
