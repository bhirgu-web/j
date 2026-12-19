/**
 * Parse an explicit comma-separated browser origin allowlist.
 * An unset/blank value disables CORS; malformed or wildcard entries fail fast.
 */
export function parseWebOrigins(value: string | undefined): false | string[] {
  if (value === undefined || value.trim() === "") return false;

  const origins = value.split(",").map((item) => item.trim());
  if (origins.some((origin) => origin.length === 0)) {
    throw new Error("WEB_ORIGIN must contain only non-empty origins separated by commas.");
  }

  const normalized = origins.map((origin) => {
    let parsed: URL;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error("WEB_ORIGIN entries must be valid absolute HTTP(S) origins.");
    }

    if (
      (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
      parsed.username !== "" ||
      parsed.password !== "" ||
      parsed.pathname !== "/" ||
      parsed.search !== "" ||
      parsed.hash !== "" ||
      parsed.origin !== origin.replace(/\/$/, "")
    ) {
      throw new Error("WEB_ORIGIN entries must be bare HTTP(S) origins without paths, credentials, queries, or fragments.");
    }

    return parsed.origin;
  });

  return [...new Set(normalized)];
}
