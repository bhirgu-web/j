export function parseGeoNamesIdAllowlist(content: string): Set<string> {
  const lines = content.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.length === 0) {
    throw new Error("--geonames-id-allowlist must contain at least one numeric GeoNames ID.");
  }

  const ids = new Set<string>();
  for (const id of lines) {
    if (!/^[0-9]+$/.test(id)) {
      throw new Error("--geonames-id-allowlist must contain one numeric GeoNames ID per line.");
    }
    if (ids.has(id)) {
      throw new Error("--geonames-id-allowlist contains duplicate IDs.");
    }
    ids.add(id);
  }
  return ids;
}
