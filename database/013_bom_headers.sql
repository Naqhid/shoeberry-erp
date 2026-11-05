-- BOM / BOT "main content" header records: the new content added per Article + Season + Revision,
-- with an Active / Inactive status. bom_type separates BOM from BOT so the two pages are independent.
-- Run against the shoeberry_erp database. Safe to re-run.

CREATE TABLE IF NOT EXISTS bom_headers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  bom_type VARCHAR(10) NOT NULL DEFAULT 'BOM',   -- 'BOM' or 'BOT'
  article VARCHAR(120) NOT NULL,
  season VARCHAR(120) NOT NULL DEFAULT '',
  revision VARCHAR(40) NOT NULL DEFAULT '1',
  status VARCHAR(20) NOT NULL DEFAULT 'Active',  -- 'Active' or 'Inactive'
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_bom_headers_type (bom_type),
  INDEX idx_bom_headers_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Link BOM lines to a header record (optional; existing style-based lines keep working).
SET @has_header := (SELECT COUNT(*) FROM information_schema.columns
                    WHERE table_schema = DATABASE() AND table_name = 'bom_lines' AND column_name = 'header_id');
SET @ddl := IF(@has_header = 0,
               'ALTER TABLE bom_lines ADD COLUMN header_id BIGINT UNSIGNED NULL AFTER style_id',
               'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
