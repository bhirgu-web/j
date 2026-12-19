# Panchang lunar-month reference and validation contract

Status: proposed engineering contract; research-only. No customer-facing calendar behavior is enabled by this document.

## Why this boundary exists

A per-lunation ingress count is only a detection primitive. It is not sufficient to assign a regional month name, decide a skipped Kshaya month name, or choose a festival observance date. Those decisions require a convention profile and surrounding lunation/solar-ingress sequence.

## Authoritative calendar references

1. The India Meteorological Department (IMD) Positional Astronomy Centre describes Rashtriya Panchang's Amanta/Sukladi month reckoning: the month begins after new moon and is named after the nirayana solar month in which the initial new moon falls. Solar months are bounded by exact solar ingress instants. Source: https://packolkata.imd.gov.in/panchang/en/explanation
2. IMD's 2026–27 regional calendar explicitly lists the UP, Bihar, MP, Rajasthan and NW India Gauna Mana sequence with **Jyaishtha Adhika** beginning 17 May 2026 and **Jyaishtha Nija** beginning 15 June 2026. This is a valuable Rajasthan-region regression target, but it is a regional Gauna Mana profile and must not be silently treated as the national Amanta Mukhya Mana profile. Source: https://packolkata.imd.gov.in/panchang/en/regional-calendars
3. IMD's 2026–27 Rashtriya Panchang preface identifies the Positional Astronomy Centre as publisher and describes its astronomical content and calculation basis. Source: https://packolkata.imd.gov.in/panchang/or/preface
4. Swiss Ephemeris documentation says sidereal positions should be computed using its sidereal calculation flag and selected sidereal mode, rather than casually subtracting an ayanamsha from tropical positions. Source: https://www.astro.com/swisseph/doc/pyswisseph3.htm


5. IMD PAC May 2026 star chart records Amavasya ending at 25:31 on 16 May (i.e. 01:31 IST on 17 May), followed by Mala Jyaishtha Sukla Pratipad. The June 2026 chart records Amavasya ending at 08:24 on 15 June and Nirayana Mithuna ingress at 12:53 that day. The regional calendar lists Jyaishtha Adhika from 17 May and Jyaishtha Nija from 15 June for UP/Bihar/MP/Rajasthan/NW India Gauna Mana. Together these published minute-resolution data support a **calendar regression** for the zero-ingress Adhika lunation; they do not certify sub-minute conjunction or ingress roots. Sources: https://packolkata.imd.gov.in/panchang/bn/vaishaka ; https://packolkata.imd.gov.in/panchang/bn/jyaishtha ; https://packolkata.imd.gov.in/panchang/en/transist_rasis ; https://packolkata.imd.gov.in/panchang/en/regional-calendars

## Required fixture record

Every astronomical regression fixture must record:

- exact UTC instant and the corresponding published local time/date, where available;
- event kind (geocentric conjunction/new moon, full moon, or sidereal solar ingress);
- ephemeris/provider and exact version;
- coordinate frame, apparent/true/geometric convention, and geocentric/topocentric choice;
- sidereal mode/ayanamsha definition for ingress events;
- independent source and source edition/page or stable URL;
- numeric tolerance and why that tolerance is appropriate;
- convention profile (for example, IMD Rashtriya Panchang Mukhya Mana vs IMD Rajasthan/NW India Gauna Mana).

Do not use an Amavasya tithi's beginning as the new-moon instant: Amavasya spans the final 12-degree elongation interval and its end is the conjunction. Published tithi boundary times can serve as an independently sourced conjunction reference only after that event definition and the source's rounding precision are recorded.

## New-moon boundary sign contract

The input to the per-lunation classifier must include `solarRashiAtNewMoon`, the sidereal solar sign occupied at the exact initial new-moon instant. The nominal Amanta month-name mapping is anchored to this boundary sign, not to the sign entered later during the lunation. The ingress stream remains independently required for Adhika/Kshaya classification. The IMD Rajasthan/NW India 2026 Jyaishtha Adhika and Jyaishtha Nija fixtures both begin with the Sun in Nirayana Vrisha (rashi index 1), while the Nija lunation contains a later Mithuna ingress (index 2). Therefore both expose the same `monthNameRashiIndex` despite different ingress counts. This is only a naming input; it does not implement regional label mapping or Kshaya skipped-name assignment.

## Required sequence-level rules before month names can ship

- Evaluate consecutive new-moon intervals and the ordered sidereal solar-ingress stream together.
- A zero-ingress lunation is an Adhika detection, but its month label must be resolved from the selected convention's surrounding sequence and reference calendar.
- A multi-ingress lunation is a Kshaya candidate, not a complete skipped-month assignment. Resolve the missing solar-month name and adjacent Adhika/regular labels from the full sequence and a reviewed regional profile.
- Keep Purnimanta's full-moon-to-full-moon presentation boundaries separate from the corresponding Amanta month classification and name mapping.
- Do not infer festivals, vrata, or muhurta observance dates from month classification alone.

## Release gate

The lunar-month feature remains `research_only` until fixtures cover ordinary, Adhika, and Kshaya sequences; all fixture metadata above is present; at least one independent IMD calendar regression is reproduced for the selected region/profile; and a domain reviewer signs off the regional convention mapping. No fixture timestamp may be reverse-engineered from a civil-date label or fabricated to make a test pass.


6. IMD PAC July 2026 star chart records Jyaishtha Krishna Amavasya ending at 15:14 on 14 July, followed by Ashadha Sukla Pratipad on 15 July; it records Nirayana Karkata ingress at 23:39 on 16 July. Combined with the June chart's Mithuna ingress at 12:53 on 15 June, this supports a minute-resolution **Jyaishtha Nija** calendar regression: the [15 June new moon, 14 July new moon) lunation contains exactly one ingress (Mithuna). The July chart is the primary source for the 14 July boundary (09:44 UTC) and 16 July ingress; third-party calendar listings are corroborative only. This remains a calendar regression, not a sub-minute ephemeris certification. Source: https://packolkata.imd.gov.in/panchang/bn/ashadha


## Implementation note — classifier v2

`new-moon-solar-ingress-classifier-v2` requires `solarRashiAtNewMoon` and returns it as `monthNameRashiIndex`. The value must be supplied by the independently validated sidereal ephemeris layer at the initial conjunction instant. It is intentionally not inferred by subtracting or incrementing ingress counts. Tests assert that the IMD Jyaishtha Adhika and Nija fixtures share Vrisha as the boundary sign even though only the Nija interval contains the Mithuna ingress. This prevents the later ingress sign from being mistaken for the month-name anchor.


## Kshaya sequence evidence and implementation boundary

The historical calendar references agree on the astronomical detection condition but describe naming at different levels:

- Sewell and Dikshit, *The Indian Calendar*, §§45 and 48, describe a lunar interval with two solar ingress events as a Kshaya candidate and explain that the omitted month name is derived from the solar-month sequence. The text also distinguishes the Adhika/Nija pair surrounding unusual sequences. Source: https://ignca.gov.in/Asi_data/34958.pdf
- S. K. Chatterjee, *Indian Calendars*, describes Kshaya as a void month when a short nirayana solar month has no new moon, and notes that a Kshaya occurrence is accompanied by two Adhika lunar months in neighboring solar months; one is treated as intercalary and the other as normal to preserve the year sequence. Source: https://www.cambridge.org/core/services/aop-cambridge-core/content/view/0661941482297D73847158FD39140765/S0252921100105901a.pdf
- Historical summaries also document differing naming practices for a suppressed month, including compound labels in some traditions. These differences are a reason not to hard-code a universal skipped-name rule. Source: https://en.wikisource.org/wiki/Page:Sewell_Dikshit_The_Indian_Calendar_(1896)_proc.djvu/44

Engineering consequences:

1. Keep solarIngressCount > 1 as a Kshaya candidate only.
2. Do not assign the skipped rashi name from the first or second ingress in isolation. Resolve it from a complete ordered sequence of solar months, new moons, and adjacent lunar intervals under an explicit regional/convention profile.
3. Require the sequence to include the neighboring intervals before and after the candidate; a single-lunation API cannot determine the surrounding Adhika/Nija treatment safely.
4. Preserve both the astronomical event sequence and the convention's rendered label as separate fields. A compound label, where required by a reviewed profile, must not overwrite the underlying skipped solar-month identity.
5. Add regression fixtures for the full Kshaya episode, including both neighboring Adhika candidates, exact conjunction/ingress instants, the selected profile, and published calendar labels, before implementing customer-visible labels.

No sequence-level Kshaya label assignment is implemented by this ADR or classifier v2. This is deliberate until an authoritative regional profile and complete independently sourced event sequence are available.


## Sequence validator implementation boundary

The research-only `validateLunarMonthSequence` primitive validates a supplied ordered stream of at least two consecutive new-moon boundaries and the solar-ingress events within that inclusive outer range. It enforces:

- each adjacent conjunction interval is within the supported 20–35 day guard;
- every ingress is within the supplied sequence range, strictly time-ordered, and advances exactly one sidereal rashi;
- the first ingress is consistent with the initial new-moon solar sign, including an ingress exactly at the initial boundary;
- each supplied new-moon boundary's solar sign agrees with the ingress sequence;
- intervals use half-open event ownership: an ingress at a new-moon boundary belongs to the interval beginning at that boundary, never the preceding interval.

The output calls multi-ingress intervals `kshaya_candidate`; it does not infer a skipped month name, regional month label, Adhika/Nija pair semantics, or observance date. The primitive is a sequence-consistency gate, not an ephemeris and not a customer-facing calendar engine. A release fixture still needs sufficient neighboring intervals to represent the complete Kshaya episode and its regional convention. These checks do not independently validate the astronomical event instants supplied by the caller.


## Historical Kshaya episode: 1904 Saka / 1982–83 CE

S. K. Chatterjee and Apurba Kumar Chakravarty, *History of Astronomy in India*, Table 9.14 (pp. 290–291), documents the 1982–83 Amanta sequence and explicitly compares three regional naming schools. The tabulated civil-date intervals are:

- 14 Jan–13 Feb 1983: the lunar interval beginning in Pausa/Dhanus and containing two solar ingresses; the book labels this interval differently by school.
- 13 Feb–14 Mar 1983: the following interval beginning in Phalguna/Kumbha, treated as Phalguna adhika by the South/West and North-West schools, but as Māgha in the Eastern school.
- 14 Mar–13 Apr 1983: Phalguna śuddha in the South/West and North-West schools.

For the **North-Western India** school, the table labels the 14 Jan–13 Feb interval **Māgha (kṣaya)** and the 13 Feb–14 Mar interval **Phālguna (adhika)**. The Eastern school instead labels the first interval Pausa (kṣaya) and the next interval Māgha; the South/West school uses a dual Pausa–Māgha treatment. This is direct evidence that the skipped-name mapping must be profile-specific, not a universal function of ingress count.

The same chapter explains the underlying event topology: a lunar interval with two saṃkrāntis corresponds to a kṣaya episode; the two adhika months and the missing month are reconciled differently by the three schools (pp. 288–291). Source: https://www.multifaiths.com/pdf/astrononyindia.pdf

**Fixture status:** this is currently a *published calendar-label regression target*, not yet an astronomical event fixture. The source table provides civil-date interval boundaries and regional labels, but not exact UTC new-moon conjunction or sidereal ingress instants. Do not synthesize those instants from the civil dates. Before using this episode as a timestamp-level test, obtain exact conjunction and ingress roots from an independently versioned ephemeris, document the sidereal mode and event convention, and cross-check the resulting interval ownership against the published table. The current sequence validator can validate those supplied roots once independently sourced; it cannot certify them.


## 1983 Kshaya episode: independent Indian ephemeris cross-check

A digitized copy of the Government Jiwaji Observatory, Ujjain, *Astronomical Ephemeris of Geocentric Places of Planets for 1983* is available at https://www.mpssbhopal.org/jiwajipanchang/ASTRONOMICAT%20EPHEMERIS%20OF%20GEOCENTRIC%20PLACES%20OF%20PLANETS%20FOR%201983.pdf . The cover identifies the publisher, year, and Saka 1904–1905; the preface says Indian Standard Time is used throughout and describes the geocentric apparent planetary positions and the Indian astronomical calculation method. Its phenomena table gives the January 14 new moon at 10:38 IST and the February 13 new moon at 06:02 IST. These convert arithmetically to 1983-01-14T05:08:00Z and 1983-02-13T00:32:00Z, respectively. The published time resolution is one minute.

This independently corroborates the two outer conjunction boundaries of the historical 14 Jan–13 Feb Kshaya interval in Table 9.14. It does **not** by itself supply the two exact sidereal solar-ingress instants required by the sequence validator. The same ephemeris's daily planetary positions are referenced to the true equinox of date, so a developer must not silently reinterpret its zodiac labels as Lahiri sidereal longitudes. Also, the OCR transcription of the following March new-moon row conflicts with modern phase tables on the civil date; do not extend the fixture beyond the two corroborated boundaries until the original page image and event convention are reconciled.

A separate Astrodienst Swiss Ephemeris sidereal (Lahiri), geocentric 1983 daily table is available at https://www.astro.com/swisseph/slae/1900/slae_1983.pdf . It is a candidate independent source for the Sun's sidereal position around the ingress roots, but daily 00:00 UT samples are not exact ingress timestamps. Compute and record roots using a pinned ephemeris implementation and verify against the printed table; do not round a daily sample into an ingress event.

**Fixture status remains:** regional calendar-label target plus independently corroborated minute-resolution conjunction endpoints. Not yet a complete timestamp-level Kshaya fixture. Exact ingress roots, the chosen Lahiri/ayanamsha convention, and the neighboring intervals still gate a full sequence test.


### Candidate Lahiri solar-ingress roots for the 1983 Kshaya interval

A minute-resolution secondary Lahiri ephemeris lists Sun entering Makara on 14 January 1983 at 14:21 IST and entering Kumbha on 13 February 1983 at 03:21 IST (UTC+05:30). Converted without rounding, these are 1983-01-14T08:51:00Z and 1983-02-12T21:51:00Z. Source: https://vedicephemeris.com/ephemeris/1983 (year-in-dates table; source states Lahiri and IST).

The Astrodienst/Swiss Ephemeris DE441 sidereal Lahiri geocentric daily table independently brackets both transitions: its Sun is still at 29°37'28 Dhanu at 00:00 UT on 14 January and at 0°38'36 Makara at 00:00 UT on 15 January; it is at 29°04'46 Makara at 00:00 UT on 12 February and at 0°05'27 Kumbha at 00:00 UT on 13 February. Source: https://www.astro.com/swisseph/slae/1900/slae_1983d.pdf (January and February 1983 daily tables; DE441, Lahiri, geocentric).

Combining these candidate ingress roots with the Government Jiwaji Observatory conjunction endpoints gives the following **minute-resolution candidate sequence** for the 14 Jan–13 Feb 1983 interval:

- new moon: 1983-01-14T05:08:00Z (Jiwaji ephemeris, 10:38 IST);
- Dhanu → Makara ingress: 1983-01-14T08:51:00Z (secondary Lahiri ephemeris; independently bracketed by DE441 daily positions);
- Makara → Kumbha ingress: 1983-02-12T21:51:00Z (secondary Lahiri ephemeris; independently bracketed by DE441 daily positions);
- next new moon: 1983-02-13T00:32:00Z (Jiwaji ephemeris, 06:02 IST).

Thus the two ingresses lie strictly inside the half-open lunation, and the Sun at its initial new moon is in Dhanu (rashi index 8). This is strong cross-source support for a two-ingress Kshaya candidate and the North-West India Māgha Kṣaya calendar label. However, the exact ingress minutes are still sourced from a secondary ephemeris, not directly recomputed from the pinned DE441/Swiss Ephemeris runtime; treat them as **candidate fixture values**, not a certified root. Do not add them to release-gating astronomical fixtures until a pinned ephemeris root calculation independently reproduces them within the documented one-minute source precision.


### Additional independent Lahiri transition bracket (1983)

The Vedic Ephemeris 1983 annual event table explicitly lists Sun ingress into Makara at 14 Jan 14:21 IST and into Kumbha at 13 Feb 03:21 IST. Its monthly daily tables state that positions are geocentric sidereal Lahiri at 05:30 IST (00:00 UT): Sun is Dhanu 29°37′28″ on 14 Jan and Makara 00°38′36″ on 15 Jan; it is Makara 29°04′46″ on 12 Feb and Kumbha 00°05′27″ on 13 Feb. This brackets both annual-table ingress events independently at daily sample resolution. Sources: https://vedicephemeris.com/ephemeris/1983 (annual event table); https://vedicephemeris.com/ephemeris/1983/january; https://vedicephemeris.com/ephemeris/1983/february.

The Swiss Ephemeris documentation describes sidereal positions as tropical positions minus the selected ayanamsha and documents SE_SIDM_LAHIRI with SEFLG_SIDEREAL. It also documents licensing choices (AGPL or a separately purchased professional license). This project must not add Swiss Ephemeris as a runtime dependency without a deliberate legal/licensing decision. Sources: https://www.astro.com/swisseph/swisseph3.htm and https://www.astro.com/swisseph/swephprg3.htm.

These sources agree on the two transition dates and the minute-resolution secondary event table, but they are not an independent execution of the same pinned DE441 root-finding implementation. Keep the 14:21 IST and 03:21 IST values in research documentation only until a separately licensed/pinned calculation reproduces them. The one-minute published precision must not be confused with a one-minute verified numerical error bound.



### 1983 neighboring conjunction and ingress evidence — research extension

The earlier OCR warning about the March 1983 new-moon row can now be narrowed: the OCR transcription of the Jiwaji phenomena table is not a safe source for that row, but independent phase tables agree on the event. Astrodienst's 1900–2000 UT phase table gives the March 1983 new moon at **1983-03-14 17:43:26 UT** and the April new moon at **1983-04-13 07:58:19 UT**. A separate DE442s-based phase calculation reports the March conjunction at 17:43:25 UTC. These are geocentric phase-event references, not a reproduction of the Jiwaji page. Sources: https://www.astro.com/swisseph/ae/lphase_1900.pdf (1983 section); https://twelvera.com/en/tools/lunar-calendar/1983/03 .

For the sidereal solar-ingress stream, the Vedic Ephemeris 1983 monthly event tables report:
- Sun enters Meena on 15 March at 00:15 IST = **1983-03-14 18:45 UTC**;
- Sun enters Mesha on 14 April at 08:46 IST = **1983-04-14 03:16 UTC**.
Its monthly pages state Lahiri sidereal positions and geocentric calculation. The Swiss Ephemeris DE441 Lahiri daily table independently brackets the March Sun transition between the 14 and 15 March 00:00 UT samples. Sources: https://vedicephemeris.com/ephemeris/1983/march ; https://vedicephemeris.com/ephemeris/1983/april ; https://www.astro.com/swisseph/slae/1900/slae_1983d.pdf .

This gives a useful **research-only extension** around the previously identified interval:
- 1983-02-13 00:32 UTC new moon (Jiwaji minute-resolution conjunction);
- 1983-03-14 17:43:26 UTC new moon (Astrodienst phase table; DE442s source corroborates to the nearest second);
- 1983-03-14 18:45 UTC candidate Lahiri ingress into Meena (secondary annual event table);
- 1983-04-13 07:58:19 UTC new moon (Astrodienst phase table);
- 1983-04-14 03:16 UTC candidate Lahiri ingress into Mesha (secondary annual event table).

Important boundary implication: the March Meena ingress occurs **after** the 14 March new moon, so under the validator's half-open ownership rule it belongs to the lunation that starts at that new moon, not to the preceding [13 February, 14 March) interval. This is consistent with the regional table's February–March Adhika followed by March–April regular treatment, but does not by itself certify the complete Kshaya episode or resolve all regional month labels.

These newly collated events are not added as release-gating fixtures. The sequence still needs the preceding December 1982 conjunction/ingress interval to represent the full neighboring Adhika/Kshaya episode, and the exact sidereal ingress roots must be independently reproduced from a pinned, licensed ephemeris implementation with documented tolerances. Published minute-resolution secondary ingress times and independently bracketed daily samples are not equivalent to independently verified root times. Keep the feature research-only.



### Preceding lunation: 15 December 1982 to 14 January 1983

The immediately preceding new moon is independently listed by the Astrodienst lunar-phase table at **1982-12-15 09:18:04 UT**. A Lahiri sidereal daily ephemeris gives the Sun at Vrischika 29°03′42″ at 00:00 UT on 15 December and Dhanu 00°04′46″ at 00:00 UT on 16 December; its event table lists the Sun entering Dhanu on 16 December at 03:38 IST (**1982-12-15 22:08 UTC**). Therefore, at the 15 December conjunction the Sun is still in Vrischika (index 7), and the Dhanu ingress occurs after that conjunction. Sources: https://www.astro.com/swisseph/ae/lphase_1900.pdf ; https://vedicephemeris.com/ephemeris/1982/december .

The next conjunction is **1983-01-14 05:08 UTC** (Jiwaji/IMD-style minute-resolution conjunction reference), and the candidate Lahiri Makara ingress is **1983-01-14 08:51 UTC**. Since the Makara ingress is after the 05:08 UTC conjunction, it belongs to the following [14 January, 13 February) lunation. Thus the preceding [15 December, 14 January) lunation contains the Dhanu ingress only and is a one-ingress/regular candidate under the sequence validator's half-open ownership rule. This is an important boundary check: the 14 January ingress must not be counted in the preceding lunation.

This supplies the immediately preceding conjunction boundary and a sourced Dhanu transition for the historical sequence. It remains research-only: the 15 December ingress time is a secondary published Lahiri event time, not an independently reproduced pinned-ephemeris root, and the 1983 ingress roots remain candidate values pending the documented root-validation gate. The December 1982 new-moon solar sign is inferred from the daily Lahiri samples bracketing the event and should be replaced by a directly evaluated pinned-ephemeris value before any release fixture is certified.
