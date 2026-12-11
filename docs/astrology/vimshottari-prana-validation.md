# Vimshottari Prana Dasha: reference validation

Status: research-only; not approved for customer-facing calculations.

## Primary textual rule checked

The English translation of *Brihat Parashara Hora Shastra*, Chapter 63, verse 1
("Effects of Prana Dashas in Sukshma Dashas") states that the Sookshma Dasha
span is multiplied by the Dasha years of each graha and divided by 120 to
obtain the Prana Dasha span.

Reference:
- https://vedpuran.net/wp-content/uploads/2021/04/brihat_parashara_hora_shastra_english_v.pdf
- PDF text location: Chapter 63, verse 1 (the opened text extraction places it
  around lines 2909-2911).
- This is an English translation; edition, translation, and verse numbering
  should be checked against the Sanskrit edition selected by the Jyotish
  review panel.

A practical calculation exposition independently states the nested formulas
for Pratyantar, Sookshma, and Prana as successive proportional divisions:
- https://www.sanatanveda.com/astrology/calculation-of-vimshottari-dasha-system/
- See "Calculation of Pratyantar Dasha and other sub periods".

## What the current engine implements

For a complete theoretical Sookshma interval of duration S and a Prana lord
with Vimshottari weight Y, the engine calculates:

Prana duration = S × Y / 120

It emits nine consecutive Prana periods, beginning with the Sookshma lord and
continuing in the standard Vimshottari lord cycle:
Ketu, Venus, Sun, Moon, Mars, Rahu, Jupiter, Saturn, Mercury.

The chapter's examples begin with same-lord pairs (for example Sun-Sun, then
Sun-Moon; Moon-Moon, then Moon-Mars), consistent with starting the inner
sequence from the Sookshma lord and advancing through the cycle.

## Important interval integrity rule

A Sookshma period may be displayed as a clipped visible interval (for example,
the part remaining after birth). That visible interval must not be used as the
parent span for Prana calculation. Prana boundaries must first be generated
from the full theoretical Sookshma start/end; any birth/as-of clipping is
applied afterward.

The Sookshma timeline therefore retains both:
- startUtc/endUtc: visible, possibly clipped interval;
- theoreticalStartUtc/theoreticalEndUtc: complete parent interval.

The Prana adapter consumes only the theoretical boundaries and applies
clipping after generating the full nine-period sequence.

## Conventions not yet certified

- The 120-year proportional subdivision is supported by the cited rule.
- The 365.25-day year is a software date-conversion convention used elsewhere
  in this implementation; the cited Prana verse establishes the ratio but
  does not by itself settle every calendar/year-length convention.
- Exact timestamp rounding, civil-calendar representation, regional practice,
  and any lineage-specific variants require review by qualified Jyotish
  practitioners against a named Sanskrit edition and worked examples.
- A separate BPHS calculation passage in R. Santhanam's English translation
  explicitly discusses Savanamana as 360 days per year for that calculation
  context (Vol. I, around printed page 56). This does not establish that the
  same 360-day convention must be used for Vimshottari Dasha; it does show why
  the platform must name and expose its chosen Dasha-year convention rather
  than treating 365.25 days as universally prescribed.
  Reference: https://www.horasad.com/download/ebooks/BRIHAT_PARASHARA_HORA_SHASTRA_1.pdf#page=55
- This validates the duration rule and sequence pattern, not predictive
  interpretations or the astronomical accuracy of the Moon/ayanamsha inputs.

## Release gate

Keep this module marked `research_only`. Before customer release, add at least
two independently computed worked examples from a named traditional reference
or qualified practitioner, verify all nested boundaries against those examples,
and record the year-length and rounding conventions explicitly.


## Reproducible arithmetic examples (software cross-checks, not lineage certification)

These examples independently recompute the nested proportional arithmetic from
the published rules. They are **not** claimed to be two complete, independently
published traditional case studies: the cited references state the formulas,
but do not provide a full set of dated Prana start/end boundaries for these
exact inputs. They are useful regression fixtures for arithmetic and sequence.

The nine lord weights used below are Ketu 7, Venus 20, Sun 6, Moon 10,
Mars 7, Rahu 18, Jupiter 16, Saturn 19, Mercury 17 (sum = 120).
Each level starts with its parent lord and proceeds in that order.

### Example A — 365.25-day software year

Input hierarchy:

- Mahadasha: Venus = 20 years
- Antardasha: Sun = 6 years
- Pratyantardasha: Moon = 10 years
- Sookshma: Mars = 7 years

The full Sookshma duration is:

`20 × 6 × 10 × 7 ÷ 120³ × 365.25 = 1.775520833333 days`

Prana sequence starts from Mars, the Sookshma lord:

| Prana lord | Weight | Full duration (minutes, rounded to 3 decimals) |
|---|---:|---:|
| Mars | 7 | 149.144 |
| Rahu | 18 | 383.513 |
| Jupiter | 16 | 340.900 |
| Saturn | 19 | 404.819 |
| Mercury | 17 | 362.206 |
| Ketu | 7 | 149.144 |
| Venus | 20 | 426.125 |
| Sun | 6 | 127.838 |
| Moon | 10 | 213.063 |
| **Total** | **120** | **2,556.750** |

The total is exactly the parent Sookshma span before display rounding.

### Example B — 360-day comparative software year

Input hierarchy:

- Mahadasha: Jupiter = 16 years
- Antardasha: Saturn = 19 years
- Pratyantardasha: Mercury = 17 years
- Sookshma: Venus = 20 years

The full Sookshma duration is:

`16 × 19 × 17 × 20 ÷ 120³ × 360 = 21.533333333333 days`

Prana sequence starts from Venus:

| Prana lord | Weight | Full duration (days, rounded to 6 decimals) |
|---|---:|---:|
| Venus | 20 | 3.588889 |
| Sun | 6 | 1.076667 |
| Moon | 10 | 1.794444 |
| Mars | 7 | 1.256111 |
| Rahu | 18 | 3.230000 |
| Jupiter | 16 | 2.871111 |
| Saturn | 19 | 3.409444 |
| Mercury | 17 | 3.050556 |
| Ketu | 7 | 1.256111 |
| **Total** | **120** | **21.533333** |

The displayed row values are rounded; the unrounded values sum to the full
parent interval. This example demonstrates the software's 360-day option,
not that 360 days is universally prescribed for Vimshottari.

### Cross-check interpretation

- BPHS Chapter 63.1 gives the Sookshma span × Prana-lord years ÷ 120 rule.
- Sanatan Veda's calculation exposition gives the same successive proportional
  formulas for Pratyantar, Sookshma, and Prana.
- The BPHS chapter's examples begin with same-lord pairs (Sun in Sun Prana,
  Moon in Moon Prana), consistent with beginning the inner cycle at the
  Sookshma lord; the standard nine-lord order supplies the subsequent sequence.
- These checks validate proportional arithmetic and sequence construction
  only. They do not validate birth Moon/ayanamsha, astronomical inputs,
  calendar-year convention, timestamp rounding, or predictive interpretations.

## Remaining independent validation gate

Before customer release, a qualified Jyotish reviewer must supply or approve
at least two fully specified worked charts from a named Sanskrit edition or
recognized lineage, including birth Moon longitude, starting balance, selected
year-length convention, and dated boundaries through Prana. Compare every
level's unrounded durations and final civil timestamps, document the edition
and rounding method, and retain reviewer sign-off. Until then the engine stays
`research_only`.


## Sanskrit verse cross-check

A separately published Sanskrit-text presentation gives BPHS Chapter 63, verse 1 as:

`पृथक् खगदशावर्षैर्हन्यात् सूक्ष्मदशामितिम् ।
खसूर्यैर्विभजेल्लिब्धर्ज्ञेय प्राणदशामितिः ॥१॥`

It presents the verse in Devanagari and IAST and translates the calculation as deriving Prana duration from the Sookshma measure and planetary Dasha-year weights, divided by 120. This is a useful Sanskrit-text cross-check alongside the English translations above, but the web presentation is not itself a critical edition. The selected Sanskrit edition and its reading of the numerical expression `kha-sūrya` must still be checked by the reviewer.

Reference:
- https://enjoylearningsanskrit.com/scriptures/parashara/chapter-63/verse-1/
- A second chapter presentation also supplies the Sanskrit verse and an English gloss explicitly reading the divisor as 120: https://vedicpupil.in/library/books/brihat-parashara-hora-shastra/chapter-63

This corroborates the arithmetic divisor used by the implementation; it does not independently establish the software's year-length convention, exact timestamp rounding, or predictive interpretation.
