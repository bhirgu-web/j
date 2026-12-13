import { validateResolvedBirthLocation, ResolvedBirthLocationInput, ResolvedBirthLocation } from "./location";

type ImportRow = ResolvedBirthLocationInput & {
  sourceProvider?: unknown;
  sourcePlaceId?: unknown;
  sourceEvidenceUrl?: unknown;
  datasetVersion?: unknown;
  datasetLicense?: unknown;
};

export type ValidBirthLocationImportRow = {
  line: number;
  place: ResolvedBirthLocation;
  evidenceUrl: string;
  datasetVersion: string;
  datasetLicense: string;
};

/** Parse and validate a JSONL dataset without touching a database. */
export function parseBirthLocationImportRows(contents: string): ValidBirthLocationImportRow[] {
  const lines = contents.split(/\r?\n/);
  const valid: ValidBirthLocationImportRow[] = [];
  const seen = new Set<string>();
  for (let index = 0; index < lines.length; index++) {
    const raw = lines[index].trim();
    if (!raw || raw.startsWith("#")) continue;
    let row: ImportRow;
    try { row = JSON.parse(raw) as ImportRow; } catch { throw new Error(`Line ${index + 1}: invalid JSON.`); }
    if (!row || typeof row !== "object" || Array.isArray(row)) throw new Error(`Line ${index + 1}: each JSONL row must be an object.`);
    if (row.sourceProvider !== "geonames" && row.sourceProvider !== "government_registry") throw new Error(`Line ${index + 1}: sourceProvider must be geonames or government_registry.`);
    if (typeof row.datasetVersion !== "string" || row.datasetVersion.trim().length < 2 || row.datasetVersion.length > 80) throw new Error(`Line ${index + 1}: datasetVersion is required.`);
    if (typeof row.datasetLicense !== "string" || row.datasetLicense.trim().length < 2 || row.datasetLicense.length > 120) throw new Error(`Line ${index + 1}: datasetLicense is required.`);
    if (row.sourceProvider === "geonames" && row.datasetLicense !== "CC BY 4.0") throw new Error(`Line ${index + 1}: GeoNames attribution requires datasetLicense=CC BY 4.0.`);
    if (typeof row.sourcePlaceId !== "string" || row.sourcePlaceId.trim().length < 2) throw new Error(`Line ${index + 1}: sourcePlaceId is required.`);
    const identity = `${row.sourceProvider}:${row.sourcePlaceId.trim()}`;
    if (seen.has(identity)) throw new Error(`Line ${index + 1}: duplicate source identity ${identity}.`);
    seen.add(identity);
    if (typeof row.elevationMeters !== "number" || !Number.isFinite(row.elevationMeters)) throw new Error(`Line ${index + 1}: sourced elevationMeters is required; zero must be an explicit source value, not a default.`);
    if (typeof row.sourceEvidenceUrl !== "string") throw new Error(`Line ${index + 1}: sourceEvidenceUrl is required.`);
    let evidence: URL;
    try { evidence = new URL(row.sourceEvidenceUrl); } catch { throw new Error(`Line ${index + 1}: sourceEvidenceUrl must be a valid URL.`); }
    if (evidence.protocol !== "https:" || !evidence.hostname || evidence.username || evidence.password) throw new Error(`Line ${index + 1}: sourceEvidenceUrl must be a credential-free HTTPS URL.`);
    const place = validateResolvedBirthLocation(row);
    valid.push({ line: index + 1, place, evidenceUrl: evidence.toString(), datasetVersion: row.datasetVersion.trim(), datasetLicense: row.datasetLicense.trim() });
  }
  if (!valid.length) throw new Error("No importable location rows found.");
  return valid;
}
