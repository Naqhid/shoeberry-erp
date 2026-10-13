-- Material requests with the same approval-chain model as npd_requests.
-- Run against the shoeberry_erp database.

CREATE TABLE IF NOT EXISTS material_requests (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  request_code VARCHAR(40) NOT NULL UNIQUE,
  material_name VARCHAR(200) NOT NULL,
  material_type VARCHAR(120) NOT NULL,
  supplier VARCHAR(200) NOT NULL DEFAULT '',
  customer VARCHAR(160) NOT NULL DEFAULT '',
  colour_reference VARCHAR(160) NOT NULL DEFAULT '',
  target_date DATE NULL,
  priority ENUM('Normal','High','Critical') NOT NULL DEFAULT 'Normal',
  description TEXT NULL,
  approval_comment TEXT NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'Draft',
  approvals JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_material_status (status),
  INDEX idx_material_supplier (supplier)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
