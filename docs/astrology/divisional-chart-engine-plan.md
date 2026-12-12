

## Prediction systems and Jyotish knowledge profiles — Phase 1A requirement

The product must not be limited to one Parashari prediction engine. Users must be able to select a clearly named prediction method/profile, and the report must identify which system produced each interpretation. These are separate rule engines over shared birth data and astronomical/chart foundations; their rules must never be blended silently.

### Required system catalogue (planned)

1. Parashari Jyotish — foundational Rashi, Bhava, Varga, Yoga, Dasha and transit interpretation.
2. Jaimini Jyotish — Chara Karaka, Arudha, Jaimini aspects, Rashi Dasha and applicable sutra-based rules.
3. Bhrigu Samhita — source/edition/lineage-specific consultation and interpretation profile. Do not claim a universal complete algorithm where source material or lineage rules are unavailable.
4. Bhrigu Nandi Nadi — separate Nadi-style planetary linkage and sequence rules; do not conflate with Bhrigu Samhita.
5. Other Nadi traditions — separate named profiles only after source and practitioner review.
6. KP (Krishnamurti Paddhati) — KP ayanamsha/profile, star lord, sub-lord, sub-sub-lord where required, cuspal sub-lords, significators and KP-specific timing rules.
7. Tajika / Varshaphal — annual chart, Muntha, Tajika aspects/yogas and annual timing rules. This is distinct from natal Parashari prediction.
8. Lal Kitab — its own house/signification, remedies and yearly chart rules; never mix its remedies or rules into Parashari output.
9. Prashna / Horary — question time and question location inputs, with a named Vedic Prashna rule profile. Western horary must remain a separate system.
10. Samudrik Shastra — physical-mark/feature interpretation only with appropriate user-provided observations or images and a separately reviewed knowledge source; it is not inferred from a birth chart.
11. Muhurta — event-purpose-specific electional rules, Panchang shuddhi and named regional/lineage policies.

### Varahamihira and source families

Include a separately searchable knowledge/reference collection for Varahamihira's works and related classical authorities (for example, Brihat Jataka and other verified works/editions). A classical author's text collection is not automatically a separate calculation engine: each predictive rule must be attributed to its text, chapter/verse or edition and implemented as a distinct rule where appropriate.

### Product and engineering requirements

- Method selector: users can choose one system, compare multiple systems side-by-side, or request a clearly labelled integrated overview. Integrated overview must preserve each system's separate conclusions and disclose disagreements.
- Every prediction must show: system/profile name, rule-set version, source/work/edition and chapter/verse or documented source reference, input chart factors, calculation basis, and confidence/limitations.
- Keep calculation engines, interpretation/rule libraries, remedy catalogues and report templates separate.
- Support Hindi and English explanations without changing the underlying calculation.
- Distinguish deterministic calculations from interpretive or lineage-dependent judgments.
- Do not fabricate missing verses, rules, quotations, remedies or predictions. If a text/lineage cannot be verified, mark it as research-needed and do not present it as authoritative.
- Add practitioner review, source licensing/copyright checks and regression fixtures before enabling each system for customer reports.
- Customer-facing prediction and paid report activation remains disabled until the relevant method passes its own acceptance gate.

### Acceptance gates

A method is not complete merely because it appears in a dropdown. It must have:
1. documented source corpus and lineage/convention;
2. explicit input requirements and calculation profile;
3. independently tested calculation rules where calculable;
4. source-grounded interpretation rules;
5. practitioner review and sample-case acceptance;
6. explainable report output and known-limitations disclosure;
7. versioned regression tests and approval to enable.

