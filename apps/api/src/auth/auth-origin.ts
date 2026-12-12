export function isTrustedAuthOrigin(
  origin: string | undefined,
  configuredOrigins: string[],
  nodeEnv: string | undefined,
): boolean {
  if (!origin || origin === "null") return false;
  const allowed = configuredOrigins.filter(Boolean);
  if (nodeEnv !== "production") {
    allowed.push("http://localhost:3000", "http://127.0.0.1:3000");
  }
  return allowed.includes(origin);
}
