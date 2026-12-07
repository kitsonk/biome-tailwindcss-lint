import { closest } from "./closest.ts";

export function validateScreenName(
  screen: string,
  screens: readonly string[],
): { message: string; suggestion?: string } | null {
  if (screens.includes(screen)) return null;

  let message = `The screen '${screen}' does not exist in your theme config.`;
  const suggestion = closest(screen, screens);
  if (suggestion !== undefined) {
    message += ` Did you mean '${suggestion}'?`;
  }
  return { message, suggestion };
}
