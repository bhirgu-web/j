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
