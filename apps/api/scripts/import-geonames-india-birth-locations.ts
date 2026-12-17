import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { Pool } from "pg";

type GeoRow = string[];
type AdminRecord = { name: string; geonameId: string };

const FEATURE_CODES = new Set(["PPL", "PPLA", "PPLA2", "PPLA3", "PPLA4", "PPLC", "PPLG", "PPLL"]);
const COUNTRY_NAME = "India";
const COUNTRY_CODE = "IN";
const BATCH_SIZE = 200;

function key(...parts: string[]): string {
  return parts.join(".");
}

function safeName(row: GeoRow): string {
  return (row[2] || row[1] || "").trim();
}

function finiteNumber(value: string | undefined, fallback?: number): number | undefined {
  if (!value?.trim()) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function classifyLocality(featureCode: string): "city" | "town" {
  return ["PPLC", "PPLA", "PPLA2", "PPLA3", "PPLA4", "PPLG"].includes(featureCode) ? "city" : "town";
}


