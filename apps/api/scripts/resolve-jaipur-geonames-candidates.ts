import { createReadStream, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { parseLgdVillageCsv, validateLgdVillageHierarchy } from "../src/astrology/lgd-village-csv";
import { parseLgdImportArguments } from "../src/astrology/lgd-import-args";
import { parseJaipurGeoNamesCrosswalkCsv } from "../src/astrology/jaipur-geonames-crosswalk";
import { resolveJaipurGeoNamesCandidatesFromAsyncLines } from "../src/astrology/jaipur-geonames-resolver";

async function main() {
  const { paths, apply } = parseLgdImportArguments(
    process.argv.slice(2),
    4,
    "Usage: pnpm --filter @karma-phal/api locations:resolve-jaipur-geonames <jaipur-lgd-villages.csv> <jaipur-geonames-crosswalk.csv> <GeoNames-allCountries.txt> <candidate-report.json> [--dry-run]",
  );
  if (apply) throw new Error("This command is validation-only. Candidate persistence requires a separately approved migration and review workflow.");
  const [lgdPath, crosswalkPath, geoNamesPath, reportPath] = paths;
  if (new Set(paths).size !== paths.length) throw new Error("Input and output paths must all be different.");
  const lgdRows = parseLgdVillageCsv(readFileSync(lgdPath, "utf8"), {
    stateCode: "8",
    stateName: "Rajasthan",
  });
  if (lgdRows.some((row) => row.districtName !== "Jaipur")) throw new Error("Jaipur resolver accepts Jaipur district LGD rows only.");
  validateLgdVillageHierarchy(lgdRows);
  const crosswalk = parseJaipurGeoNamesCrosswalkCsv(readFileSync(crosswalkPath, "utf8"), lgdRows);
  if (!crosswalk.reviewedRows.length) {
    const report = {
      mode: "VALIDATION_ONLY", district: "Jaipur", lgdRows: lgdRows.length,
      inhabitedLgdRows: lgdRows.filter((row) => row.villageStatus === "Inhabitant").length,
      reviewedMappings: 0, unresolvedMappings: crosswalk.unresolvedRows.length,
      resolvedCandidates: 0, rejectedMappings: 0, calculationReady: false, databaseWrites: 0,
    };
    writeFileSync(reportPath, JSON.stringify(report, null, 2) + "\n", { flag: "wx" });
    console.log(JSON.stringify(report, null, 2));
    return;
  }
  const stream = createInterface({ input: createReadStream(geoNamesPath, { encoding: "utf8" }), crlfDelay: Infinity });
  const result = await resolveJaipurGeoNamesCandidatesFromAsyncLines(crosswalk, stream);
  const report = {
    mode: "VALIDATION_ONLY",
    district: "Jaipur",
    lgdRows: lgdRows.length,
    inhabitedLgdRows: lgdRows.filter((row) => row.villageStatus === "Inhabitant").length,
    reviewedMappings: result.reviewedMappings,
    unresolvedMappings: result.unresolvedMappings,
    resolvedCandidates: result.resolvedCandidates.length,
    rejectedMappings: result.rejectedMappings,
    calculationReady: false,
    databaseWrites: 0,
    candidateReport: reportPath,
  };
  writeFileSync(reportPath, JSON.stringify({ summary: report, candidates: result.resolvedCandidates }, null, 2) + "\n", { flag: "wx" });
  console.log(JSON.stringify(report, null, 2));
}
main().catch((error: unknown) => {
  console.error("Jaipur GeoNames candidate resolution failed:", error);
  process.exitCode = 1;
});
