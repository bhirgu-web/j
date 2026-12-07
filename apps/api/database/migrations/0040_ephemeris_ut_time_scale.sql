-- Explicitly support Horizons' UT observer time scale while preserving legacy UTC rows.
ALTER TABLE ephemeris_research_comparisons
  DROP CONSTRAINT IF EXISTS ephemeris_research_comparisons_time_scale_check;
ALTER TABLE ephemeris_research_comparisons
  ADD CONSTRAINT ephemeris_research_comparisons_time_scale_check
  CHECK (time_scale IN ('UT','UTC','TT','TDB'));
