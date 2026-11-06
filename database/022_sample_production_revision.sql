-- Sample production revisions: saving again for the same NPD request creates a new record
-- with the next revision (1, 2, 3...) instead of overwriting. Safe to re-run.
SET @has_col := (SELECT COUNT(*) FROM information_schema.columns
                 WHERE table_schema = DATABASE() AND table_name = 'sample_production_entries' AND column_name = 'revision');
SET @ddl := IF(@has_col = 0,
  'ALTER TABLE sample_production_entries ADD COLUMN revision INT UNSIGNED NOT NULL DEFAULT 1 AFTER sample_order',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
