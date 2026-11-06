-- BOT (Bill of Tooling) lines per BOT header record. Replaces the old tooling checklist on the BOT page.
-- total_cost = qty * tool_cost (stored so reports don't need to recompute). Safe to re-run.
CREATE TABLE IF NOT EXISTS bot_lines (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  header_id BIGINT UNSIGNED NOT NULL,
  tool VARCHAR(255) NOT NULL,
  tool_cost DECIMAL(14,2) NOT NULL DEFAULT 0,
  expected_tool_life INT UNSIGNED NOT NULL DEFAULT 0,  -- in pairs
  supplier_reference VARCHAR(255) NOT NULL DEFAULT '',
  amortization_method VARCHAR(80) NOT NULL DEFAULT '',
  uom VARCHAR(80) NOT NULL DEFAULT '',
  qty DECIMAL(12,3) NOT NULL DEFAULT 1,
  total_cost DECIMAL(16,2) NOT NULL DEFAULT 0,
  sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_bot_lines_header (header_id),
  CONSTRAINT fk_bot_lines_header FOREIGN KEY (header_id) REFERENCES bom_headers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
