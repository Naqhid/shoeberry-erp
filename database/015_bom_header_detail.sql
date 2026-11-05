-- Option A: BOM/BOT lines and the BOT tooling checklist attach to a main-content
-- header record (bom_headers.id) instead of a style. Safe to re-run.

-- Allow bom_lines.style_id to be null (lines now belong to a header).
SET @style_nullable := (SELECT IS_NULLABLE FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'bom_lines' AND column_name = 'style_id');
SET @ddl := IF(@style_nullable = 'NO',
  'ALTER TABLE bom_lines MODIFY COLUMN style_id BIGINT UNSIGNED NULL',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- One tooling checklist per header (BOT). Keyed by header_id.
CREATE TABLE IF NOT EXISTS bom_header_tooling (
  header_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  checklist JSON NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_header_tooling FOREIGN KEY (header_id) REFERENCES bom_headers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
