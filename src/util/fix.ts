import {
  type AnyJsAstNode,
  type CodeFix,
  createMutation,
  factory,
  type JsAstToken,
  type JsTokenKind,
} from "@biomejs/runtime/plugin";

/**
 * Code fix that rewrites one literal's content token with `newText`.
 * Multiple diagnostics in one literal share the same complete rewrite so
 * Biome converges in one `--write`.
 */
export function replaceLiteralFix(
  node: AnyJsAstNode,
  token: JsAstToken,
  newText: string,
  message: string,
  kind: "safe" | "unsafe",
): CodeFix {
  const mutation = createMutation(node);
  mutation.replaceToken(token, factory.token(token.kind as JsTokenKind, newText));
  return { mutation, message, kind };
}
