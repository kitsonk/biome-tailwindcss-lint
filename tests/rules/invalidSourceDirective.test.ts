import { describe, expect, it } from "vitest";
import { runLint } from "../helpers/runBiome.ts";

const EMPTY_SOURCE_MSG = "The source directive requires a path to a directory.";

describe("invalidSourceDirective", () => {
  it("source(): empty paths require a directory", () => {
    const source = `
    const css = \`
      @import 'tailwindcss' source();
      @import 'tailwindcss' source('');
      @import 'tailwindcss' source("");
      @tailwind utilities source();
      @tailwind utilities source('');
      @tailwind utilities source("");
    \`;
  `;
    const r = runLint({ "example.ts": source });
    expect(r.diagnostics).toHaveLength(6);
    for (const d of r.diagnostics) expect(d.message).toBe(EMPTY_SOURCE_MSG);
  });

  it("source(no) suggests source(none)", () => {
    const source = `
    const css = \`
      @import 'tailwindcss' source(no);
      @tailwind utilities source(no);
    \`;
  `;
    const r = runLint({ "example.ts": source });
    expect(r.diagnostics).toHaveLength(2);
    for (const d of r.diagnostics) expect(d.message).toBe("`source(no)` is invalid. Did you mean `source(none)`?");
  });

  it("valid quoted source paths produce no diagnostics", () => {
    const source = `
    const css = \`
      @import 'tailwindcss' source('../app');
      @tailwind utilities source('../app');
      @import 'tailwindcss' source("../app");
      @tailwind utilities source("../app");
      @import 'tailwindcss' source(none);
    \`;
  `;
    expect(runLint({ "example.ts": source }).diagnostics).toEqual([]);
  });

  it("Windows-style source paths are rejected", () => {
    const source = [
      "const css = `",
      "  @import 'tailwindcss' source('C:\\\\absolute\\\\path');",
      "  @import 'tailwindcss' source('C:relative.txt');",
      "`;",
    ].join("\n");
    const r = runLint({ "example.ts": source });
    expect(r.diagnostics).toHaveLength(2);
    expect(r.diagnostics[0]?.message).toBe(
      "POSIX-style paths are required with `source(…)` but `C:\\absolute\\path` is a Windows-style path.",
    );
    expect(r.diagnostics[1]?.message).toBe(
      "POSIX-style paths are required with `source(…)` but `C:relative.txt` is a Windows-style path.",
    );
  });

  it("@source none is invalid", () => {
    const r = runLint({ "example.ts": "const css = `@source none;`;\n" });
    expect(r.diagnostics).toHaveLength(1);
    expect(r.diagnostics[0]?.message).toBe(
      "`@source none;` is not valid. Did you mean to use `source(none)` on an `@import`?",
    );
  });

  it("@source inline(…) and quoted @source are valid", () => {
    const source = `
    const css = \`
      @source inline(flex);
      @source './pages';
      @source not './vendor';
    \`;
  `;
    expect(runLint({ "example.ts": source }).diagnostics).toEqual([]);
  });

  it("invalid unquoted @source", () => {
    const r = runLint({ "example.ts": "const css = `@source no;`;\n" });
    expect(r.diagnostics).toHaveLength(1);
    expect(r.diagnostics[0]?.message).toBe("`@source no;` is invalid.");
  });

  it("double-quoted string CSS also scanned for source()", () => {
    const r = runLint({ "example.ts": "const css = \"@import 'tailwindcss' source();\";\n" });
    expect(r.diagnostics).toHaveLength(1);
    expect(r.diagnostics[0]?.message).toBe(EMPTY_SOURCE_MSG);
  });
});
