import assert from "node:assert/strict";
import test from "node:test";
import {
  KnowledgeRegistry,
  KnowledgeRegistryError,
  validateKnowledgeRule,
  type KnowledgeRule,
  type KnowledgeSource,
} from "./knowledge-provenance.registry";

const source: KnowledgeSource = {
  sourceId: "source-test-1",
  title: "Test critical edition",
  authorOrCompiler: "Traditional compiler",
  tradition: "parashari",
  language: "Sanskrit",
  edition: "Test edition, 1st edition",
  sourceType: "critical_edition",
  locator: { kind: "chapter_verse", value: "Chapter 1, verse 1" },
};

const baseRule: KnowledgeRule = {
  ruleId: "rule-test-1",
  ruleVersion: "1.0.0",
  title: "Test rule",
  statement: "A test statement, not an asserted astrological rule.",
  tradition: "parashari",
  domain: "kundli",
  evidenceStatus: "proposed",
  sourceIds: ["source-test-1"],
  limitations: ["Test fixture only."],
};

test("registry stores sources and versioned rules", () => {
  const registry = new KnowledgeRegistry();
  registry.registerSource(source);
  registry.registerRule(baseRule);
  assert.equal(registry.findSource(source.sourceId)?.title, source.title);
  assert.equal(registry.findRule(baseRule.ruleId, baseRule.ruleVersion)?.evidenceStatus, "proposed");
  assert.equal(registry.listRules("parashari").length, 1);
});

test("rejects duplicate source IDs and rule versions", () => {
  const registry = new KnowledgeRegistry();
  registry.registerSource(source);
  assert.throws(() => registry.registerSource(source), KnowledgeRegistryError);
  registry.registerRule(baseRule);
  assert.throws(() => registry.registerRule(baseRule), KnowledgeRegistryError);
});

test("rejects rules that refer to unknown sources", () => {
  const registry = new KnowledgeRegistry();
  assert.throws(() => registry.registerRule(baseRule), /Unknown source ID/);
});

test("verified rule requires precise source locator and reviewer approval", () => {
  const noLocator = new Map([[source.sourceId, { ...source, locator: undefined }]]);
  assert.throws(
    () => validateKnowledgeRule({ ...baseRule, evidenceStatus: "verified", reviewer: {
      reviewerId: "reviewer-1",
      role: "subject_matter_expert",
      reviewedAtUtc: "2026-01-01T00:00:00.000Z",
      decision: "approved",
      notes: "Reviewed against the cited edition.",
    } }, noLocator),
    /precise locator/,
  );

  const sources = new Map([[source.sourceId, source]]);
  assert.throws(
    () => validateKnowledgeRule({ ...baseRule, evidenceStatus: "verified" }, sources),
    /approving reviewer/,
  );
});

test("verified rule accepts a located source and explicit approval metadata", () => {
  const verified: KnowledgeRule = {
    ...baseRule,
    evidenceStatus: "verified",
    reviewer: {
      reviewerId: "reviewer-1",
      role: "subject_matter_expert",
      reviewedAtUtc: "2026-01-01T00:00:00.000Z",
      decision: "approved",
      notes: "Reviewed against the cited edition.",
    },
  };
  assert.equal(validateKnowledgeRule(verified, new Map([[source.sourceId, source]])).evidenceStatus, "verified");
});

test("URL locators reject non-HTTP schemes", () => {
  const registry = new KnowledgeRegistry();
  assert.throws(
    () => registry.registerSource({ ...source, locator: { kind: "url", value: "javascript:alert(1)" } }),
    /HTTP or HTTPS/,
  );
});
