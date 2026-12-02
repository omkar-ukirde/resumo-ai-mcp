/** Only same-site paths may be used as a post-sign-in destination. */
export function safeNextPath(value: string | undefined | null | string[], fallback = "/dashboard"): string {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\") || /[\r\n]/.test(raw)) {
    return fallback;
  }
  // Never bounce back to the auth pages themselves.
  return /^\/(login|signup)\b/.test(raw) ? fallback : raw;
}
