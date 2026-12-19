# 1982–83 independent root screening (research only)

Method: locally installed Swiss Ephemeris 2.10.03, Moshier analytical ephemeris
(FLG_MOSEPH), SIDM_LAHIRI for solar ingress; calc_ut for geocentric apparent
positions. New moon: signed tropical Moon minus Sun longitude = 0. Ingress:
signed sidereal Sun minus target longitude = 0. Brent bracket +/- 0.15 days
around published candidate, tolerance 1e-10 Julian days. Times below are
UT from calc_ut, displayed as UTC for screening only: UT1 vs UTC and model
conventions can affect comparison. Not a DE441 root certification. No
Swiss Ephemeris runtime dependency is introduced.

| Event | Published candidate UTC | Moshier UT (approx UTC) | Difference seconds |
|---|---|---|---:|
| New moon Dec 15 | 09:18:04 | 09:18:02.803 | -1.20 |
| Dhanu ingress Dec 15 | 22:08:00 | 22:07:43.061 | -16.94 |
| New moon Jan 14 | 05:08:00 | 05:07:46.469 | -13.53 |
| Makara ingress Jan 14 | 08:51:00 | 08:50:41.673 | -18.33 |
| Kumbha ingress Feb 12 | 21:51:00 | 21:50:33.857 | -26.14 |
| New moon Feb 13 | 00:32:00 | 00:31:50.571 | -9.43 |
| New moon Mar 14 | 17:43:26 | 17:43:26.148 | +0.15 |
| Meena ingress Mar 14 | 18:45:00 | 18:44:56.402 | -3.60 |
| New moon Apr 13 | 07:58:19 | 07:58:17.333 | -1.67 |
| Mesha ingress Apr 14 | 03:16:00 | 03:16:27.698 | +27.70 |

Published candidates and their sources are in
`apps/api/src/astrology/panchang-lunar-month-research-fixtures.ts`.
All ingress and minute-precision new-moon comparisons are within one
published minute. The two second-precision phase references differ by more
than one second; do not treat them as passing a one-second gate. Different
time scales and ephemeris conventions need investigation. These results
do not certify the application's Astronomy Engine or linearized ayanamsha.
Keep regional labels separate and do not promote these to release fixtures.
Next: reproduce with a pinned independent JPL ephemeris and documented
UTC/UT1/TT conversion and sidereal convention, then compare application roots.


## Pinned independent screening record

The ten Moshier screening results are now also captured as typed data in
`apps/api/src/astrology/panchang-independent-root-reference.ts`. The
registry records the event identity, event convention, reference timestamp,
published candidate, signed delta and explicit research-only status. Its
model metadata pins Swiss Ephemeris 2.10.03, `SEFLG_MOSEPH`,
`swe_calc_ut / calc_ut`, geocentric apparent ecliptic longitude and
`SE_SIDM_LAHIRI` for solar ingress. A matching test checks that the
provenance and time-scale warning cannot silently disappear.

Important: `calc_ut` returns UT, and the historical run represented those
UT1 values as UTC labels without a rigorous UT1-to-UTC correction. The
registry therefore names the values `referenceUt1LabelledUtc`; they must not
be passed off as certified UTC event instants. The root registry is a
reproducibility record for the earlier screening run, not an independent
production oracle. A future high-precision gate still needs a pinned JPL
ephemeris run with explicit TT/UT1/UTC conversion, Delta-T/EOP provenance,
and event conventions aligned with the application.
