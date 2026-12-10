/** Convert an INR major-unit amount to integer paise without floating-point rounding. */
export function parseInrAmountToPaise(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (typeof value === "number" && !Number.isFinite(value)) return null;
  const raw = String(value);
  const match = /^(0|[1-9]\\d*)(?:\\.(\\d{1,2}))?$/.exec(raw);
  if (!match) return null;
  const rupees = BigInt(match[1]);
  const paise = BigInt((match[2] ?? "").padEnd(2, "0") || "0");
  const total = rupees * 100n + paise;
  if (total <= 0n || total > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(total);
}
