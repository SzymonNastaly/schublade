ALTER TABLE contents ADD COLUMN skipped_at INTEGER;
ALTER TABLE contents ADD COLUMN prioritized_at INTEGER;
ALTER TABLE contents ADD COLUMN page_count INTEGER CHECK (page_count IS NULL OR page_count > 0);
ALTER TABLE contents ADD COLUMN pages_counted_at INTEGER;
