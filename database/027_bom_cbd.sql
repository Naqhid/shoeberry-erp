-- Editable fields of the Cost Breakdown Document (CBD) per BOM record. Safe to re-run.
CREATE TABLE IF NOT EXISTS bom_cbd (
  header_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  currency VARCHAR(10) NOT NULL DEFAULT 'USD',
  exchange_rate DECIMAL(12,4) NOT NULL DEFAULT 85,   -- INR per 1 unit of currency
  target_cost DECIMAL(14,2) NOT NULL DEFAULT 0,      -- INR per pair
  other_costs JSON NULL,                             -- [{name, description, costInr}]
  remarks TEXT NULL,
  prepared_by VARCHAR(120) NOT NULL DEFAULT '',
  checked_by VARCHAR(120) NOT NULL DEFAULT '',
  approved_by VARCHAR(120) NOT NULL DEFAULT '',
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_bom_cbd_header FOREIGN KEY (header_id) REFERENCES bom_headers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
