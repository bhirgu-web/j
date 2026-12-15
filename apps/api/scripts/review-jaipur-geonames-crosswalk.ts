import { readFileSync } from "node:fs";
import { parseLgdVillageCsv, validateLgdVillageHierarchy } from "../src/astrology/lgd-village-csv";
import { parseLgdImportArguments } from "../src/astrology/lgd-import-args";
import { parseJaipurGeoNamesCrosswalkCsv } from "../src/astrology/jaipur-geonames-crosswalk";

async function main() {
  const { paths, apply } = parseLgdImportArguments(
    process.argv.slice(2),
    2,
    "Usage: pnpm --filter @karma-phal/api locations:review-jaipur-geonames <jaipur-lgd-villages.csv> <jaipur-geonames-crosswalk.csv> [--dry-run]",
  );
  if (apply) throw new Error("This command is validation-only. GeoNames candidate persistence requires a separately approved migration and review workflow.");
  const [lgdPath, crosswalkPath] = paths;
  const lgdRows = parseLgdVillageCsv(readFileSync(lgdPath, "utf8"), {
    stateCode: "8",
    stateName: "Rajasthan",
  });
  if (lgdRows.some((row) => row.districtName !== "Jaipur")) {
    throw new Error("Jaipur crosswalk validation accepts Jaipur district LGD rows only.");
  }
  validateLgdVillageHierarchy(lgdRows);
  const result = parseJaipurGeoNamesCrosswalkCsv(readFileSync(crosswalkPath, "utf8"), lgdRows);
  console.log(JSON.stringify({
    mode: "VALIDATION_ONLY",
    district: "Jaipur",
    lgdRows: lgdRows.length,
    inhabitedLgdRows: lgdRows.filter((row) => row.villageStatus === "Inhabitant").length,
    crosswalkRows: result.totalRows,
    reviewedMappings: result.reviewedRows.length,
    unresolvedMappings: result.unresolvedRows.length,
    candidateCoordinatesImported: 0,
    candidateElevationsImported: 0,
    timezonesImported: 0,
    calculationReady: false,
    databaseWrites: 0,
  }, null, 2));
}
main().catch((error: unknown) => {
  console.error("Jaipur GeoNames crosswalk validation failed:", error);
  process.exitCode = 1;
});
