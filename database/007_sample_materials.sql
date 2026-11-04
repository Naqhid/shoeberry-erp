-- Sample materials (with swatch image BLOB) and a quantity column on material_requests.
-- Run against the shoeberry_erp database. Safe to re-run.

CREATE TABLE IF NOT EXISTS sample_materials (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  material_code VARCHAR(60) NOT NULL UNIQUE,
  description VARCHAR(255) NOT NULL,
  category VARCHAR(80) NOT NULL DEFAULT '',
  uom VARCHAR(80) NOT NULL DEFAULT '',
  supplier VARCHAR(200) NOT NULL DEFAULT '',
  sample_requirement VARCHAR(120) NOT NULL DEFAULT '',
  notes TEXT NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'Pending',
  file_name VARCHAR(255) NULL,
  mime_type VARCHAR(100) NULL,
  image_data MEDIUMBLOB NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_sample_materials_status (status),
  INDEX idx_sample_materials_category (category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Required quantity for a material request (e.g. "5 metres"). Added only if missing.
SET @has_qty := (SELECT COUNT(*) FROM information_schema.columns
                 WHERE table_schema = DATABASE() AND table_name = 'material_requests' AND column_name = 'quantity');
SET @ddl := IF(@has_qty = 0,
               'ALTER TABLE material_requests ADD COLUMN quantity VARCHAR(80) NOT NULL DEFAULT '''' AFTER colour_reference',
               'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
