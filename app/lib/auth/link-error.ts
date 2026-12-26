// Message for ?error= on the sign-in page, set by the callback when a link could not be used.
export function linkErrorMessage(code: string | null): string | null {
  if (code === "link_invalid") {
    return "That link was opened in a different browser from the one that asked for it, or it was already used. Ask for a new link below, then open it in this same browser.";
  }
  if (code === "missing_code") {
    return "That link has expired or was already used. Ask for a new one below, and open it once, in this same browser.";
  }
  return null; // Unknown values are never shown, so a crafted address cannot put text on this page.
}
