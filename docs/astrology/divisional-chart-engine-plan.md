# Divisional chart engine — Phase 1A implementation plan

Status: implementation specification; not customer-enabled.

## Scope

Implement and validate the following Parashari varga set as separately versioned calculation outputs:

| Varga | Sanskrit name | Reference subject |
|---|---|---|
| D1 | Rashi | Whole-chart foundation |
| D2 | Hora | Wealth |
| D3 | Drekkana | Siblings, courage |
| D4 | Chaturthamsa | Fortune, home, property |
| D7 | Saptamsa | Children |
| D9 | Navamsa | Marriage, dharma, fortune |
| D10 | Dasamsa | Work, status, identity |
| D12 | Dvadasamsa | Parents |
| D16 | Shodasamsa | Vehicles, comforts |
| D20 | Vimsamsa | Worship, spiritual practice |
| D24 | Chaturvimsamsa | Education |
| D27 | Bhamsa/Nakshatramsa | Strength and weakness |
| D30 | Trimsamsa | Difficulties and afflictions |
| D40 | Khavedamsa | Auspicious/inauspicious influences |
| D45 | Akshavedamsa | Fine-grained assessment |
| D60 | Shashtiamsa | Subtle karmic assessment |

## Required output contract

Each chart result must include:
- varga identifier and algorithm version;
- ascendant sign and degree-in-varga where defined;
- 12 houses with sign and assigned grahas;
- source sidereal longitude for every graha;
- mapping rule identifier and source citation/version;
- birth instant, coordinates, timezone, ayanamsha and node convention;
- warnings when birth-time precision is insufficient for a stable varga result.

Do not present a divisional chart as a newly calculated independent planetary ephemeris. Varga positions are derived from the selected sidereal natal longitudes using the named mapping convention.

## Calculation safety and correctness gates

1. Keep each varga mapping as a pure, independently tested function.
2. Preserve exact segment-boundary behavior and test values immediately before, at and after every boundary.
3. Test all 12 signs, sign parity, 0°/30° wrap, and graha/lagna mapping.
4. Keep disputed or lineage-dependent mappings explicit as named profiles; never silently mix rules.
5. D60 and other time-sensitive outputs must expose birth-time sensitivity warnings.
6. Store the exact calculation profile/version in every generated report.
7. Do not enable customer output until independent golden fixtures and practitioner review pass.

## Convention decisions required before production

The image references identify the 16 vargas and their subject labels, but do not specify the precise mapping rules. Before claiming tradition-certified results, document and approve:
- Hora (D2) allocation convention;
- Drekkana (D3) mapping convention;
- Chaturthamsa (D4) mapping convention;
- Saptamsa (D7) odd/even sign sequence;
- Navamsa (D9) starting-sign sequence;
- Dasamsa (D10) odd/even sign sequence;
- Dvadasamsa (D12) sequence;
- Shodasamsa (D16) sequence;
- Vimsamsa (D20) sequence;
- Chaturvimsamsa (D24) odd/even sequence;
- Bhamsa (D27) sequence;
- Trimsamsa (D30) unequal-segment convention and sign parity;
- D40, D45 and D60 mapping conventions;
- treatment of Rahu/Ketu, ascendant and boundary rounding.

## Delivery sequence

1. Confirm conventions against primary Jyotish references and practitioner review.
2. Implement mapping primitives with unit tests.
3. Add all 16 chart builders and golden fixtures.
4. Add API response and North/South Indian chart renderers.
5. Add detail tables, saved chart, print and PDF.
6. Complete independent validation and customer acceptance.

Current Kundli calculation foundation remains research-only. The preliminary linearized mean Lahiri algorithm must not be labelled true/verified Lahiri.
