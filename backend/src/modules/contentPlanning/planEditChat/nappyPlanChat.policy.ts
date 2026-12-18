/**
 * Host-side policy helpers (Section F — not model tools).
 * Used inside tool bodies for ingestion / URL fetches.
 */

const DEFAULT_BLOCKED_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "0.0.0.0",
  "::1",
  "metadata.google.internal",
]);

export function isBlockedIngestionHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/\.$/, "");
  if (DEFAULT_BLOCKED_HOSTS.has(h)) return true;
  if (h.endsWith(".local")) return true;
  return false;
}

/** Throws if URL host is disallowed for user-supplied links in chat ingestion tools. */
export function assertUrlPolicyForIngestion(rawUrl: string): void {
  let u: URL;
  try {
    u = new URL(rawUrl);
  } catch {
    throw new Error("INVALID_URL");
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") {
    throw new Error("URL_SCHEME_NOT_ALLOWED");
  }
  if (isBlockedIngestionHost(u.hostname)) {
    throw new Error("URL_HOST_BLOCKED");
  }
}

export function assertLinksPolicy(links: string[]): void {
  for (const l of links.slice(0, 50)) {
    assertUrlPolicyForIngestion(l);
  }
}
