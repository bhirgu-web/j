/**
 * Evidence and review registry for interpretive Jyotish knowledge.
 *
 * This registry stores provenance and review state only. It does not assert
 * that a traditional statement is authentic, calculate a prediction, or
 * authorize publication merely because a record is structurally valid.
 */
export type KnowledgeTradition =
  | "parashari"
  | "jaimini"
  | "bhrigu_samhita"
  | "bhrigu_nandi_nadi"
  | "other_nadi"
  | "kp"
  | "tajika"
  | "lal_kitab"
  | "prashna"
  | "samudrik"
  | "muhurta"
  | "classical_text"
  | "regional_panchang";

export type KnowledgeDomain = "kundli" | "panchang" | "prediction" | "muhurta" | "upaya";
export type EvidenceStatus =
  | "proposed"
  | "needs_locator"
  | "partially_verified"
  | "reference_only"
  | "tradition_specific"
  | "verified"
  | "deprecated";

export interface KnowledgeSource {
  sourceId: string;
  title: string;
  authorOrCompiler?: string;
  editorOrTranslator?: string;
  tradition: KnowledgeTradition;
  language: string;
  edition: string;
  publisher?: string;
  publicationYear?: number;
  sourceType: "primary_text" | "critical_edition" | "translation" | "almanac" | "institutional_reference" | "practitioner_record";
  locator?: {
    kind: "chapter_verse" | "page" | "section" | "url" | "catalogue_id";
    value: string;
  };
  notes?: string;
}

export interface KnowledgeRule {
  ruleId: string;
  ruleVersion: string;
  title: string;
  statement: string;
  tradition: KnowledgeTradition;
  domain: KnowledgeDomain;
  evidenceStatus: EvidenceStatus;
  sourceIds: readonly string[];
  interpretationNotes?: string;
  limitations: readonly string[];
  reviewer?: {
    reviewerId: string;
    role: "subject_matter_expert" | "practitioner" | "editorial_reviewer";
    reviewedAtUtc: string;
    decision: "approved" | "needs_revision" | "rejected";
    notes: string;
  };
}

export class KnowledgeRegistryError extends TypeError {
  constructor(message: string) {
    super(message);
    this.name = "KnowledgeRegistryError";
  }
}

function text(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim().length === 0 || value.length > 2000) {
    throw new KnowledgeRegistryError(`${field} is required.`);
  }
  return value.trim();
}

function enumValue<T extends string>(value: unknown, values: readonly T[], field: string): T {
  if (typeof value !== "string" || !values.includes(value as T)) {
    throw new KnowledgeRegistryError(`${field} has an unsupported value.`);
  }
  return value as T;
}

function validUtc(value: string): boolean {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString() === value;
}

export function validateKnowledgeSource(source: KnowledgeSource): KnowledgeSource {
  if (!source || typeof source !== "object") throw new KnowledgeRegistryError("Source record is required.");
  text(source.sourceId, "Source ID");
  text(source.title, "Source title");
  enumValue(source.tradition, ["parashari", "jaimini", "bhrigu_samhita", "bhrigu_nandi_nadi", "other_nadi", "kp", "tajika", "lal_kitab", "prashna", "samudrik", "muhurta", "classical_text", "regional_panchang"], "Source tradition");
  text(source.language, "Source language");
  text(source.edition, "Source edition");
  enumValue(source.sourceType, ["primary_text", "critical_edition", "translation", "almanac", "institutional_reference", "practitioner_record"], "Source type");
  if (source.publicationYear !== undefined && (!Number.isInteger(source.publicationYear) || source.publicationYear < 1 || source.publicationYear > 3000)) {
    throw new KnowledgeRegistryError("Publication year must be a valid four-digit year.");
  }
  if (source.locator) {
    enumValue(source.locator.kind, ["chapter_verse", "page", "section", "url", "catalogue_id"], "Source locator kind");
    text(source.locator.value, "Source locator");
    if (source.locator.kind === "url" && !/^https?:\/\//i.test(source.locator.value)) {
      throw new KnowledgeRegistryError("URL locators must use HTTP or HTTPS.");
    }
  }
  return source;
}

export function validateKnowledgeRule(
  rule: KnowledgeRule,
  knownSources: ReadonlyMap<string, KnowledgeSource>,
): KnowledgeRule {
  if (!rule || typeof rule !== "object") throw new KnowledgeRegistryError("Knowledge rule is required.");
  text(rule.ruleId, "Rule ID");
  text(rule.ruleVersion, "Rule version");
  text(rule.title, "Rule title");
  text(rule.statement, "Rule statement");
  enumValue(rule.tradition, ["parashari", "jaimini", "bhrigu_samhita", "bhrigu_nandi_nadi", "other_nadi", "kp", "tajika", "lal_kitab", "prashna", "samudrik", "muhurta", "classical_text", "regional_panchang"], "Rule tradition");
  enumValue(rule.domain, ["kundli", "panchang", "prediction", "muhurta", "upaya"], "Rule domain");
  enumValue(rule.evidenceStatus, ["proposed", "needs_locator", "partially_verified", "reference_only", "tradition_specific", "verified", "deprecated"], "Evidence status");
  if (!Array.isArray(rule.sourceIds) || !Array.isArray(rule.limitations)) {
    throw new KnowledgeRegistryError("Source IDs and limitations must be explicit arrays.");
  }
  for (const sourceId of rule.sourceIds) {
    text(sourceId, "Rule source ID");
    if (!knownSources.has(sourceId)) throw new KnowledgeRegistryError(`Unknown source ID: ${sourceId}`);
  }
  if (rule.evidenceStatus === "verified") {
    if (rule.sourceIds.length === 0 || rule.sourceIds.some((id) => !knownSources.get(id)?.locator)) {
      throw new KnowledgeRegistryError("Verified rules require at least one registered source with a precise locator.");
    }
    const reviewer = rule.reviewer;
    if (!reviewer || reviewer.decision !== "approved" || !validUtc(reviewer.reviewedAtUtc)) {
      throw new KnowledgeRegistryError("Verified rules require an approving reviewer and canonical UTC review timestamp.");
    }
    text(reviewer.reviewerId, "Reviewer ID");
    text(reviewer.notes, "Reviewer notes");
    enumValue(reviewer.role, ["subject_matter_expert", "practitioner", "editorial_reviewer"], "Reviewer role");
  }
  return rule;
}

/** In-memory catalogue helper; persistence and authorization are separate concerns. */
export class KnowledgeRegistry {
  private readonly sources = new Map<string, KnowledgeSource>();
  private readonly rules = new Map<string, KnowledgeRule>();

  registerSource(source: KnowledgeSource): void {
    validateKnowledgeSource(source);
    if (this.sources.has(source.sourceId)) throw new KnowledgeRegistryError(`Duplicate source ID: ${source.sourceId}`);
    this.sources.set(source.sourceId, Object.freeze({ ...source }));
  }

  registerRule(rule: KnowledgeRule): void {
    validateKnowledgeRule(rule, this.sources);
    const key = `${rule.ruleId}@${rule.ruleVersion}`;
    if (this.rules.has(key)) throw new KnowledgeRegistryError(`Duplicate rule version: ${key}`);
    this.rules.set(key, Object.freeze({ ...rule, sourceIds: Object.freeze([...rule.sourceIds]), limitations: Object.freeze([...rule.limitations]) }));
  }

  findSource(sourceId: string): KnowledgeSource | undefined {
    return this.sources.get(sourceId);
  }

  findRule(ruleId: string, ruleVersion: string): KnowledgeRule | undefined {
    return this.rules.get(`${ruleId}@${ruleVersion}`);
  }

  listRules(tradition?: KnowledgeTradition): readonly KnowledgeRule[] {
    return [...this.rules.values()].filter((rule) => tradition === undefined || rule.tradition === tradition);
  }
}
