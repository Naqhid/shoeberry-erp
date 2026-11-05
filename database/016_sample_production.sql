-- Sample Production: a production entry per sample plan. Inherits NPD Request ID,
-- Style and planned completion date from Sample Planning; records actual output.
-- Run against the shoeberry_erp database. Safe to re-run.

DROP TABLE IF EXISTS sample_production_photos;
DROP TABLE IF EXISTS sample_production_orders;

CREATE TABLE IF NOT EXISTS sample_production_entries (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  sample_plan_id BIGINT UNSIGNED NOT NULL,
  sample_order VARCHAR(80) NOT NULL DEFAULT '',
  stage VARCHAR(80) NOT NULL DEFAULT 'Proto 1',
  planned_pairs INT UNSIGNED NOT NULL DEFAULT 0,
  produced_pairs INT UNSIGNED NOT NULL DEFAULT 0,
  sample_room_owner VARCHAR(200) NOT NULL DEFAULT '',
  actual_completion_date DATE NULL,
  remarks TEXT NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'In Progress',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_sample_prod_plan FOREIGN KEY (sample_plan_id) REFERENCES sample_plans(id) ON DELETE CASCADE,
  INDEX idx_sample_prod_plan (sample_plan_id),
  INDEX idx_sample_prod_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Optional production photos stored as BLOBs, linked to an entry.
CREATE TABLE IF NOT EXISTS sample_production_photos (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  entry_id BIGINT UNSIGNED NOT NULL,
  file_name VARCHAR(255) NULL,
  mime_type VARCHAR(100) NULL,
  image_data MEDIUMBLOB NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_sample_prod_photo_entry FOREIGN KEY (entry_id) REFERENCES sample_production_entries(id) ON DELETE CASCADE,
  INDEX idx_sample_prod_photo_entry (entry_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
