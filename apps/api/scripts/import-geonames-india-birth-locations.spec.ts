import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const apiRoot = fileURLToPath(new URL("../", import.meta.url));
const importerPath = fileURLToPath(new URL("./import-geonames-india-birth-locations.ts", import.meta.url));

function geoRow(input: {
  id: string; name: string; featureClass: string; featureCode: string;
  admin1?: string; admin2?: string; admin3?: string;
  latitude?: string; longitude?: string; timeZone?: string;
}): string {
  const row = Array.from({ length: 19 }, () => "");
  row[0] = input.id;
  row[1] = input.name;
  row[2] = input.name;
  row[4] = input.latitude ?? "";
  row[5] = input.longitude ?? "";
  row[6] = input.featureClass;
  row[7] = input.featureCode;
  row[8] = "IN";
  row[10] = input.admin1 ?? "";
  row[11] = input.admin2 ?? "";
  row[12] = input.admin3 ?? "";
  row[15] = "250";
  row[17] = input.timeZone ?? "";
  row[18] = "2026-12-18";
  return row.join("\t");
}

function fixtureRows(duplicateLocality = false): string[] {
  const rows = [
    geoRow({ id: "1000", name: "Rajasthan", featureClass: "A", featureCode: "ADM1", admin1: "24" }),
    geoRow({ id: "1001", name: "Test District", featureClass: "A", featureCode: "ADM2", admin1: "24", admin2: "1" }),
    geoRow({ id: "1002", name: "Test Tehsil", featureClass: "A", featureCode: "ADM3", admin1: "24", admin2: "1", admin3: "1" }),
    geoRow({ id: "2000", name: "Test Village", featureClass: "P", featureCode: "PPL", admin1: "24", admin2: "1", admin3: "1", latitude: "26.9", longitude: "75.8", timeZone: "Asia/Kolkata" }),
  ];
  if (duplicateLocality) rows.push(rows[3]);
  return rows;
}

async function withFixture(run: (inputPath: string, allowlistPath: string, source: string, allowlist: string) => Promise<void> | void, duplicateLocality = false) {
  const directory = await mkdtemp(join(tmpdir(), "geonames-import-test-"));
  try {
    const source = fixtureRows(duplicateLocality).join("\n") + "\n";
    const allowlist = "2000\n";
    const inputPath = join(directory, "IN.txt");
    const allowlistPath = join(directory, "allowlist.txt");
    await writeFile(inputPath, source, "utf8");
    await writeFile(allowlistPath, allowlist, "utf8");
    await run(inputPath, allowlistPath, source, allowlist);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

function invokeImporter(inputPath: string, allowlistPath: string, extraArgs: string[] = []) {
  const env = { ...process.env };
  delete env.DATABASE_URL;
  delete env.KARMA_PHAL_STAGING_DATABASE_URL;
  delete env.KARMA_PHAL_ENV;
  return spawnSync(process.execPath, [
    "--import", "tsx", importerPath,
    `--input=${inputPath}`,
    "--geonames-admin1-code=24",
    "--feature-codes=PPL",
    `--geonames-id-allowlist=${allowlistPath}`,
    ...extraArgs,
  ], { cwd: apiRoot, env, encoding: "utf8", timeout: 30_000 });
}

test("runs the real importer CLI in dry-run mode and reports exact input hashes", async () => {
  await withFixture((inputPath, allowlistPath, source, allowlist) => {
    const result = invokeImporter(inputPath, allowlistPath);
    assert.equal(result.status, 0, result.stderr);
    const output = JSON.parse(result.stdout);
    assert.equal(output.mode, "dry-run");
    assert.equal(output.sourceRows, 4);
    assert.equal(output.candidates, 1);
    assert.equal(output.allowlistSize, 1);
    assert.equal(output.allowlistMatched, 1);
    assert.equal(output.sampleCandidates[0].localityName, "Test Village");
    assert.equal(output.sampleCandidates[0].latitude, 26.9);
    assert.equal(output.sampleCandidates[0].longitude, 75.8);
    assert.equal(output.sourceDumpSha256, createHash("sha256").update(source).digest("hex"));
    assert.equal(output.allowlistSha256, createHash("sha256").update(allowlist).digest("hex"));
  });
});

test("rejects duplicate allowlisted source IDs before any batch can be inserted", async () => {
  await withFixture((inputPath, allowlistPath) => {
    const result = invokeImporter(inputPath, allowlistPath);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /duplicate allowlisted ID 2000/);
    assert.doesNotMatch(result.stdout, /"mode": "apply"/);
  }, true);
});

test("rejects a missing or ineligible allowlist ID before any batch can be inserted", async () => {
  await withFixture(async (inputPath, allowlistPath) => {
    await writeFile(allowlistPath, "999999\n", "utf8");
    const result = invokeImporter(inputPath, allowlistPath);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Allowlist validation failed: 1 IDs were not found/);
  });
});

test("rejects apply before opening a database when staging safety is not configured", async () => {
  await withFixture((inputPath, allowlistPath) => {
    const result = invokeImporter(inputPath, allowlistPath, ["--apply", "--confirm-staging"]);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /DATABASE_URL is required with --apply/);
  });
});
