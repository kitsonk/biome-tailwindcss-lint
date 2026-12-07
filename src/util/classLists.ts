/**
 * JSX `class` / `className` static class-list extraction for lint rules.
 */

import type {
  JsAstToken,
  JsStringLiteralExpression,
  JsTemplateExpression,
  JsxAttribute,
  JsxString,
} from "@biomejs/runtime/plugin";

export type ClassToken = {
  className: string;
  /** Offsets within the enclosing literal text (quotes included for JS strings). */
  start: number;
  end: number;
};

export const CLASS_ATTRS = new Set(["class", "className"]);

type ClassValueNode = JsxString | JsStringLiteralExpression | JsTemplateExpression;

export type ClassListSource = {
  /** Full value text (JS string incl. quotes/backticks; JSX string content only). */
  text: string;
  /** Single token holding that text (fix target). */
  contentToken: JsAstToken | undefined;
  /** Node the diagnostic should highlight (the literal). */
  node: ClassValueNode;
};

/**
 * Split a class-list string into tokens with literal-relative offsets.
 * `contentStart` is the offset of `classList[0]` within the literal text.
 */
export function tokenizeClassList(classList: string, contentStart: number): ClassToken[] {
  const parts = classList.split(/(\s+)/);
  const tokens: ClassToken[] = [];
  let index = 0;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i] ?? "";
    if (i % 2 === 0 && part.length > 0) {
      tokens.push({
        className: part,
        start: contentStart + index,
        end: contentStart + index + part.length,
      });
    }
    index += part.length;
  }
  return tokens;
}

function stringRegion(node: ClassValueNode): CssRegion | null {
  if (node.kind === "JSX_STRING") {
    const text = node.valueToken;
    if (text == null) return null;
    return { text, contentToken: node.token("valueToken"), contentStart: 1 };
  }
  if (node.kind === "JS_STRING_LITERAL_EXPRESSION") {
    const text = node.valueToken;
    if (text == null) return null;
    return { text, contentToken: node.token("valueToken"), contentStart: 1 };
  }
  if (node.kind === "JS_TEMPLATE_EXPRESSION") {
    const elements = node.elements;
    if (elements.some((el) => el.kind === "JS_TEMPLATE_ELEMENT")) return null;
    const chunk = elements.find((el) => el.kind === "JS_TEMPLATE_CHUNK_ELEMENT");
    if (!chunk) return null;
    // Chunk tokens exclude the backticks (unlike JS_STRING_LITERAL tokens, which
    // include their quotes), so the content starts at offset 0.
    return { text: chunk.templateChunkToken ?? "", contentToken: chunk.token("templateChunkToken"), contentStart: 0 };
  }
  return null;
}

type CssRegion = {
  text: string;
  contentToken: JsAstToken | undefined;
  contentStart: number;
};

/** Class-list source (text + tokens) for a JSX attribute, or `null`. */
export function classListSource(attr: JsxAttribute): ClassListSource | null {
  if (attr.name?.kind !== "JSX_NAME") return null;
  const name = attr.name.valueToken;
  if (!name || !CLASS_ATTRS.has(name)) return null;

  const value = attr.initializer?.value;
  if (!value) return null;

  let node: ClassValueNode | undefined;
  if (value.kind === "JSX_STRING") {
    node = value;
  } else if (value.kind === "JSX_EXPRESSION_ATTRIBUTE_VALUE") {
    const expr = value.expression;
    if (expr?.kind === "JS_STRING_LITERAL_EXPRESSION" || expr?.kind === "JS_TEMPLATE_EXPRESSION") {
      node = expr;
    }
  }
  if (!node) return null;

  const region = stringRegion(node);
  if (!region) return null;
  return { text: region.text, contentToken: region.contentToken, node };
}

/** Tokens inside a class-list source. Offsets are relative to `source.text`. */
export function classTokensFromSource(source: ClassListSource): ClassToken[] {
  const region = stringRegion(source.node);
  if (!region) return [];
  const body = region.contentStart === 0 ? region.text : region.text.slice(1, -1);
  // Template chunks already exclude backticks; normalize to backtick-wrapped
  // offsets so fixes replace the token with the same text shape.
  return tokenizeClassList(body, region.contentStart);
}
