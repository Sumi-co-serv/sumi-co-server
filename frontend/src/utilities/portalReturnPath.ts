/** Only return users to the known portal routes, never to arbitrary external URLs. */
export function portalReturnPath(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || /[\\\r\n\t]/.test(value)) return "/portal";
  try {
    const url = new URL(value, "https://portal.invalid");
    if (url.origin !== "https://portal.invalid") return "/portal";
    if (!/^\/(portal|profile|students|courses)(?:\/|$)/.test(url.pathname)) return "/portal";
    return url.pathname + url.search + url.hash;
  } catch {
    return "/portal";
  }
}
