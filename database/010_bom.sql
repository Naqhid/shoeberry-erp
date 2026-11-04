-- BOM / BOT: engineering BOM lines per style and the tooling (bill of tooling) checklist per style.
-- Run against the shoeberry_erp database. Safe to re-run.

CREATE TABLE IF NOT EXISTS bom_lines (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  style_id BIGINT UNSIGNED NOT NULL,
  component VARCHAR(120) NOT NULL,
  material VARCHAR(200) NOT NULL,
  usage_qty DECIMAL(10,3) NOT NULL DEFAULT 0,
  uom VARCHAR(80) NOT NULL DEFAULT '',
  revision INT UNSIGNED NOT NULL DEFAULT 1,
  sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_bom_line_style FOREIGN KEY (style_id) REFERENCES styles(id) ON DELETE CASCADE,
  INDEX idx_bom_line_style (style_id, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One tooling checklist per style: JSON booleans keyed by checklist item key.
CREATE TABLE IF NOT EXISTS bom_tooling (
  style_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  checklist JSON NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_bom_tooling_style FOREIGN KEY (style_id) REFERENCES styles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
