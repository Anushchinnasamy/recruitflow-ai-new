-- Advisory (blocking=false) rows are never deleted on decision like blocking rows are -
-- they're kept as a tombstone (resolved_at set) so a retroactively-computed offer for
-- an older job HR already declined/approved doesn't resurface on every page view.
-- NULL = still open/undecided.
ALTER TABLE awaiting_enrichment ADD COLUMN resolved_at TIMESTAMPTZ;
