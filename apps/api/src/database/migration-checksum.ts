import { createHash } from "node:crypto";

export function calculateMigrationChecksum(sql: string): string {
  return createHash("sha256").update(sql, "utf8").digest("hex");
}

export function assertMigrationChecksum(
  name: string,
  storedChecksum: string | null,
  currentChecksum: string,
): void {
  if (storedChecksum !== null && storedChecksum !== currentChecksum) {
    throw new Error(
      `Migration drift detected for ${name}: the applied SQL no longer matches its recorded SHA-256 checksum.`,
    );
  }
}
