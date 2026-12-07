/**
 * Static JS/TS string-like regions that may hold CSS (for Tailwind at-rules).
 *
 * Yields the full literal text (quotes/backticks included) so regex match
 * offsets align with the literal.
 */

import type { JsAstToken, JsStringLiteralExpression, JsTemplateExpression } from "@biomejs/runtime/plugin";

export type CssStringRegion = {
  /** Full literal text, including quotes/backticks. */
  text: string;
  /** Single token holding the literal content (fix target). */
  contentToken: JsAstToken | undefined;
};

type CssStringNode = JsStringLiteralExpression | JsTemplateExpression;
/** Static template: no `JS_TEMPLATE_ELEMENT` child (templates with expressions are skipped). */
function isStaticTemplate(node: JsTemplateExpression): boolean {
  return !node.elements.some((el) => el.kind === "JS_TEMPLATE_ELEMENT");
}

function regionFrom(node: CssStringNode): CssStringRegion | null {
  if (node.kind === "JS_STRING_LITERAL_EXPRESSION") {
    const text = node.valueToken;
    if (text == null) return null;
    return { text, contentToken: node.token("valueToken") };
  }
  if (node.kind === "JS_TEMPLATE_EXPRESSION") {
    if (!isStaticTemplate(node)) return null;
    const chunk = node.elements.find((el) => el.kind === "JS_TEMPLATE_CHUNK_ELEMENT");
    if (!chunk) return null;
    const text = chunk.templateChunkToken;
    if (text == null) return null;
    return { text, contentToken: chunk.token("templateChunkToken") };
  }
  return null;
}

/** Literal text + content token for a string/static-template node, or `null`. */
export function staticStringRegion(node: CssStringNode): CssStringRegion | null {
  return regionFrom(node);
}
