import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  getVargaProfile,
  isVargaMappingApproved,
  isVargaProfileApproved,
  listVargaProfiles,
  SHODASHAVARGA,
} from "./varga-profile.registry";

test("registers exactly the requested sixteen divisional charts", () => {
  const profiles = listVargaProfiles();
  assert.equal(profiles.length, 16);
  assert.deepEqual(
    profiles.map((profile) => profile.division),
    [1, 2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 27, 30, 40, 45, 60],
  );
  assert.deepEqual(
    profiles.map((profile) => profile.name),
    SHODASHAVARGA.map((item) => item.name),
  );
});

test("keeps every mapping blocked until source and practitioner approval exist", () => {
  for (const profile of listVargaProfiles()) {
    assert.equal(profile.status, "research_only");
    if (profile.division === 1) {
      assert.equal(profile.mappingStatus, "implemented");
      assert.equal(profile.mappingConventionId, "d1-rashi-identity-mapping-research-v1");
    } else if (profile.division === 9) {
      assert.equal(profile.mappingStatus, "implemented");
      assert.equal(profile.mappingConventionId, "parashari-navamsa-nine-equal-segments-v1");
    } else if (profile.division === 2) {
      assert.equal(profile.mappingStatus, "implemented");
      assert.equal(profile.mappingConventionId, "parashari-d2-odd-sun-even-moon-half-sign-v1");
    } else if (profile.division === 3) {
      assert.equal(profile.mappingStatus, "implemented");
      assert.equal(profile.mappingConventionId, "parashari-d3-same-fifth-ninth-equal-decans-v1");
    } else if (profile.division === 4) {
      assert.equal(profile.mappingStatus, "implemented");
      assert.equal(profile.mappingConventionId, "parashari-d4-same-fourth-seventh-tenth-equal-quarters-v1");
    } else if (profile.division === 7) {
      assert.equal(profile.mappingStatus, "implemented");
      assert.equal(profile.mappingConventionId, "parashari-d7-odd-self-even-seventh-seven-equal-parts-v1");
    } else if (profile.division === 10) {
      assert.equal(profile.mappingStatus, "implemented");
      assert.equal(profile.mappingConventionId, "parashari-d10-odd-self-even-ninth-ten-equal-parts-v1");
    } else if (profile.division === 12) {
      assert.equal(profile.mappingStatus, "implemented");
      assert.equal(profile.mappingConventionId, "parashari-d12-same-sign-twelve-equal-parts-v1");
    } else if (profile.division === 16) {
      assert.equal(profile.mappingStatus, "implemented");
      assert.equal(profile.mappingConventionId, "parashari-d16-movable-aries-fixed-leo-dual-sagittarius-sixteen-equal-parts-v1");
    } else if (profile.division === 20) {
      assert.equal(profile.mappingStatus, "implemented");
      assert.equal(profile.mappingConventionId, "parashari-d20-movable-aries-fixed-sagittarius-dual-leo-twenty-equal-parts-v1");
    } else if (profile.division === 24) {
      assert.equal(profile.mappingStatus, "implemented");
      assert.equal(profile.mappingConventionId, "parashari-d24-odd-leo-even-cancer-twenty-four-equal-parts-v1");
    } else if (profile.division === 27) {
      assert.equal(profile.mappingStatus, "implemented");
      assert.equal(profile.mappingConventionId, "parashari-d27-element-fire-aries-earth-cancer-air-libra-water-capricorn-27-equal-parts-v1");
    } else if (profile.division === 30) {
      assert.equal(profile.mappingStatus, "implemented");
      assert.equal(profile.mappingConventionId, "parashari-d30-odd-even-unequal-five-lord-segments-v1");
    } else if (profile.division === 40) {
      assert.equal(profile.mappingStatus, "implemented");
      assert.equal(profile.mappingConventionId, "parashari-d40-odd-aries-even-libra-forty-equal-parts-v1");
    } else if (profile.division === 45) {
      assert.equal(profile.mappingStatus, "implemented");
      assert.equal(profile.mappingConventionId, "parashari-d45-movable-aries-fixed-leo-dual-sagittarius-45-equal-parts-v1");
    } else if (profile.division === 60) {
      assert.equal(profile.mappingStatus, "implemented");
      assert.equal(profile.mappingConventionId, "bphs-d60-dual-convention-explicit-research-v1");
    } else {
      assert.equal(profile.mappingStatus, "not_implemented");
      assert.equal(profile.mappingConventionId, null);
    }
    assert.deepEqual(profile.sourceReferenceIds, []);
    assert.equal(profile.reviewerId, null);
    assert.equal(isVargaMappingApproved(profile.division), false);
  }
});

test("registers D9 implementation without approving or enabling it", () => {
  const profile = getVargaProfile(9);
  assert.ok(profile);
  assert.equal(profile.status, "research_only");
  assert.equal(profile.mappingStatus, "implemented");
  assert.equal(profile.sourceReferenceIds.length, 0);
  assert.equal(profile.reviewerId, null);
  assert.equal(isVargaMappingApproved(9), false);
  assert.ok(profile.limitations.some((item) => item.includes("not yet recorded")));
});

test("registers D2 implementation without approving or enabling it", () => {
  const profile = getVargaProfile(2);
  assert.ok(profile);
  assert.equal(profile.status, "research_only");
  assert.equal(profile.mappingStatus, "implemented");
  assert.equal(profile.sourceReferenceIds.length, 0);
  assert.equal(profile.reviewerId, null);
  assert.equal(isVargaMappingApproved(2), false);
  assert.ok(profile.limitations.some((item) => item.includes("Odd signs")));
});

test("looks up only supported integer division numbers", () => {
  assert.equal(getVargaProfile(9)?.name, "Navamsa");
  assert.equal(getVargaProfile(60)?.name, "Shashtiamsa");
  assert.equal(getVargaProfile(5), undefined);
  assert.equal(getVargaProfile(9.5), undefined);
  assert.equal(getVargaProfile(Number.NaN), undefined);
  assert.equal(getVargaProfile(-1), undefined);
});

test("registers D1 as an identity mapping without approving or enabling it", () => {
  const profile = getVargaProfile(1);
  assert.ok(profile);
  assert.equal(profile.mappingStatus, "implemented");
  assert.equal(profile.mappingConventionId, "d1-rashi-identity-mapping-research-v1");
  assert.equal(profile.status, "research_only");
  assert.equal(isVargaMappingApproved(1), false);
  assert.ok(profile.limitations.some((item) => item.includes("identity mapping")));
});

test("registers D3 implementation without approving or enabling it", () => {
  const profile = getVargaProfile(3);
  assert.ok(profile);
  assert.equal(profile.status, "research_only");
  assert.equal(profile.mappingStatus, "implemented");
  assert.equal(profile.mappingConventionId, "parashari-d3-same-fifth-ninth-equal-decans-v1");
  assert.equal(profile.sourceReferenceIds.length, 0);
  assert.equal(profile.reviewerId, null);
  assert.equal(isVargaMappingApproved(3), false);
  assert.ok(profile.limitations.some((item) => item.includes("Source edition")));
});

test("registers D4 implementation without approving or enabling it", () => {
  const profile = getVargaProfile(4);
  assert.ok(profile);
  assert.equal(profile.status, "research_only");
  assert.equal(profile.mappingStatus, "implemented");
  assert.equal(profile.mappingConventionId, "parashari-d4-same-fourth-seventh-tenth-equal-quarters-v1");
  assert.equal(profile.sourceReferenceIds.length, 0);
  assert.equal(profile.reviewerId, null);
  assert.equal(isVargaMappingApproved(4), false);
  assert.ok(profile.limitations.some((item) => item.includes("Source edition")));
});

test("registers D7 implementation without approving or enabling it", () => {
  const profile = getVargaProfile(7);
  assert.ok(profile);
  assert.equal(profile.status, "research_only");
  assert.equal(profile.mappingStatus, "implemented");
  assert.equal(profile.mappingConventionId, "parashari-d7-odd-self-even-seventh-seven-equal-parts-v1");
  assert.equal(profile.sourceReferenceIds.length, 0);
  assert.equal(profile.reviewerId, null);
  assert.equal(isVargaMappingApproved(7), false);
  assert.ok(profile.limitations.some((item) => item.includes("Source edition")));
});

test("registers D10 implementation without approving or enabling it", () => {
  const profile = getVargaProfile(10);
  assert.ok(profile);
  assert.equal(profile.status, "research_only");
  assert.equal(profile.mappingStatus, "implemented");
  assert.equal(profile.mappingConventionId, "parashari-d10-odd-self-even-ninth-ten-equal-parts-v1");
  assert.equal(profile.sourceReferenceIds.length, 0);
  assert.equal(profile.reviewerId, null);
  assert.equal(isVargaMappingApproved(10), false);
  assert.ok(profile.limitations.some((item) => item.includes("Source edition")));
});

test("registers D12 implementation without approving or enabling it", () => {
  const profile = getVargaProfile(12);
  assert.ok(profile);
  assert.equal(profile.status, "research_only");
  assert.equal(profile.mappingStatus, "implemented");
  assert.equal(profile.mappingConventionId, "parashari-d12-same-sign-twelve-equal-parts-v1");
  assert.equal(profile.sourceReferenceIds.length, 0);
  assert.equal(profile.reviewerId, null);
  assert.equal(isVargaMappingApproved(12), false);
  assert.ok(profile.limitations.some((item) => item.includes("Source edition")));
});


test("registers D16 research mapping without source approval or activation", () => {
  const profile = getVargaProfile(16);
  assert.ok(profile);
  assert.equal(profile.status, "research_only");
  assert.equal(profile.mappingStatus, "implemented");
  assert.equal(profile.mappingConventionId, "parashari-d16-movable-aries-fixed-leo-dual-sagittarius-sixteen-equal-parts-v1");
  assert.deepEqual(profile.sourceReferenceIds, []);
  assert.equal(profile.reviewerId, null);
  assert.equal(isVargaMappingApproved(16), false);
  assert.ok(profile.limitations.some(item => item.includes("Source edition")));
});


test("registers D20 research mapping without source approval or activation", () => {
  const profile = getVargaProfile(20);
  assert.ok(profile);
  assert.equal(profile.status, "research_only");
  assert.equal(profile.mappingStatus, "implemented");
  assert.equal(profile.mappingConventionId, "parashari-d20-movable-aries-fixed-sagittarius-dual-leo-twenty-equal-parts-v1");
  assert.deepEqual(profile.sourceReferenceIds, []);
  assert.equal(profile.reviewerId, null);
  assert.equal(isVargaMappingApproved(20), false);
  assert.ok(profile.limitations.some(item => item.includes("Source edition")));
});


test("registers D24 research mapping without source approval or activation", () => {
  const profile = getVargaProfile(24);
  assert.ok(profile);
  assert.equal(profile.status, "research_only");
  assert.equal(profile.mappingStatus, "implemented");
  assert.equal(profile.mappingConventionId, "parashari-d24-odd-leo-even-cancer-twenty-four-equal-parts-v1");
  assert.deepEqual(profile.sourceReferenceIds, []);
  assert.equal(profile.reviewerId, null);
  assert.equal(isVargaMappingApproved(24), false);
  assert.ok(profile.limitations.some(item => item.includes("Source edition")));
});


test("registers D27 research mapping without source approval or activation", () => {
  const profile = getVargaProfile(27);
  assert.ok(profile);
  assert.equal(profile.status, "research_only");
  assert.equal(profile.mappingStatus, "implemented");
  assert.equal(profile.mappingConventionId, "parashari-d27-element-fire-aries-earth-cancer-air-libra-water-capricorn-27-equal-parts-v1");
  assert.deepEqual(profile.sourceReferenceIds, []);
  assert.equal(profile.reviewerId, null);
  assert.equal(isVargaMappingApproved(27), false);
  assert.ok(profile.limitations.some(item => item.includes("Source edition")));
});


test("registers D30 research mapping without source approval or activation", () => {
  const profile = getVargaProfile(30);
  assert.ok(profile);
  assert.equal(profile.status, "research_only");
  assert.equal(profile.mappingStatus, "implemented");
  assert.equal(profile.mappingConventionId, "parashari-d30-odd-even-unequal-five-lord-segments-v1");
  assert.deepEqual(profile.sourceReferenceIds, []);
  assert.equal(profile.reviewerId, null);
  assert.equal(isVargaMappingApproved(30), false);
  assert.ok(profile.limitations.some(item => item.includes("Source edition")));
});


test("registers D40 and D45 research mappings without approval or activation", () => {
  for (const [division, convention] of [[40, "parashari-d40-odd-aries-even-libra-forty-equal-parts-v1"], [45, "parashari-d45-movable-aries-fixed-leo-dual-sagittarius-45-equal-parts-v1"]] as const) {
    const profile = getVargaProfile(division);
    assert.ok(profile);
    assert.equal(profile.status, "research_only");
    assert.equal(profile.mappingStatus, "implemented");
    assert.equal(profile.mappingConventionId, convention);
    assert.deepEqual(profile.sourceReferenceIds, []);
    assert.equal(profile.reviewerId, null);
    assert.equal(isVargaMappingApproved(division), false);
    assert.ok(profile.limitations.some(item => item.includes("Source edition")));
  }
});


test("registers D60 as dual-convention research mapping without approval or activation", () => {
  const profile = getVargaProfile(60);
  assert.ok(profile);
  assert.equal(profile.status, "research_only");
  assert.equal(profile.mappingStatus, "implemented");
  assert.equal(profile.mappingConventionId, "bphs-d60-dual-convention-explicit-research-v1");
  assert.deepEqual(profile.sourceReferenceIds, []);
  assert.equal(profile.reviewerId, null);
  assert.equal(isVargaMappingApproved(60), false);
  assert.ok(profile.limitations.some(item => item.includes("birth-time sensitive")));
});


test("requires explicit approved/enabled status, verified mapping, source and reviewer", () => {
  const base = getVargaProfile(9)!;
  assert.equal(isVargaProfileApproved({ ...base, status: "practitioner_review", mappingStatus: "verified", sourceReferenceIds: ["source:1"], reviewerId: "reviewer:1" }), false);
  assert.equal(isVargaProfileApproved({ ...base, status: "approved", mappingStatus: "implemented", sourceReferenceIds: ["source:1"], reviewerId: "reviewer:1" }), false);
  assert.equal(isVargaProfileApproved({ ...base, status: "approved", mappingStatus: "verified", sourceReferenceIds: [], reviewerId: "reviewer:1" }), false);
  assert.equal(isVargaProfileApproved({ ...base, status: "enabled", mappingStatus: "verified", sourceReferenceIds: ["source:1"], reviewerId: null }), false);
  assert.equal(isVargaProfileApproved({ ...base, status: "approved", mappingStatus: "verified", sourceReferenceIds: ["source:1"], reviewerId: "reviewer:1" }), true);
  assert.equal(isVargaProfileApproved(undefined), false);
});


test("rejects blank or malformed Varga approval provenance", () => {
  const base = getVargaProfile(9)!;
  const approved = {
    ...base,
    status: "approved" as const,
    mappingStatus: "verified" as const,
    mappingConventionId: "parashari-d9-reviewed-v1",
    sourceReferenceIds: ["source:edition:1"],
    reviewerId: "reviewer:1",
  };
  assert.equal(isVargaProfileApproved({ ...approved, mappingConventionId: " " }), false);
  assert.equal(isVargaProfileApproved({ ...approved, reviewerId: " " }), false);
  assert.equal(isVargaProfileApproved({ ...approved, sourceReferenceIds: [" "] }), false);
  assert.equal(isVargaProfileApproved({ ...approved, sourceReferenceIds: ["" ] }), false);
  assert.equal(isVargaProfileApproved({ ...approved, sourceReferenceIds: [] }), false);
  assert.equal(isVargaProfileApproved({ ...approved, sourceReferenceIds: null as any }), false);
});


test("rejects duplicate and oversized Varga approval source references", () => {
  const base = getVargaProfile(9)!;
  const approved = {
    ...base,
    status: "approved" as const,
    mappingStatus: "verified" as const,
    mappingConventionId: "parashari-d9-reviewed-v1",
    reviewerId: "reviewer:1",
  };
  assert.equal(isVargaProfileApproved({
    ...approved, sourceReferenceIds: ["source:1", " source:1 "],
  }), false);
  assert.equal(isVargaProfileApproved({
    ...approved, sourceReferenceIds: ["x".repeat(161)],
  }), false);
  assert.equal(isVargaProfileApproved({
    ...approved, sourceReferenceIds: ["source:1", 7 as any],
  }), false);
});
