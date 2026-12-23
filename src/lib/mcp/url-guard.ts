/**
 * Network-safety check for a URL. Callers that perform outbound fetches must
 * also apply isTrustedLibraryImageUrl; public HTTPS alone is not sufficient.
 */
export function isSafeImageUrl(raw: string): boolean {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.protocol !== "https:" || u.username || u.password) return false;
  if (u.port && u.port !== "443") return false;
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host.includes(".") && !host.includes(":")) return false;
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  )
    return false;
  if (host.includes(":")) return false; // reject raw IPv6 literals
  const m = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
  }
  return true;
}

/**
 * Restrict server-side image downloads to signed files in the app's private
 * library. Trusted base URLs come from server configuration, never the caller.
 */
export function isTrustedLibraryImageUrl(
  raw: string,
  trustedStorageBaseUrls: Array<string | undefined>,
): boolean {
  if (!isSafeImageUrl(raw)) return false;
  const url = new URL(raw);
  if (!url.pathname.includes("/storage/v1/object/sign/library/")) return false;

  return trustedStorageBaseUrls.some((base) => {
    if (!base) return false;
    try {
      const trusted = new URL(base);
      return trusted.protocol === "https:" && url.origin === trusted.origin;
    } catch {
      return false;
    }
  });
}
