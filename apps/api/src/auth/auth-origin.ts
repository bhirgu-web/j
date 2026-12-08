export function isTrustedAuthOrigin(
  origin: string | undefined,
  configuredOrigins: string | undefined,
  nodeEnv: string | undefined,
): boolean {
  if (typeof origin !== "string" || origin.length === 0 || origin === "null") {
    return false;
  }

  const configured = (configuredOrigins ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const developmentOrigins = nodeEnv === "production"
    ? []
    : ["http://localhost:3000", "http://127.0.0.1:3000"];

  return [...configured, ...developmentOrigins].includes(origin);
}
