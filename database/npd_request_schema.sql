-- Run this against your existing shoeberry_erp database.
-- If npd_requests already exists from the earlier backend, this leaves it in place.
CREATE TABLE IF NOT EXISTS npd_requests (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  request_code VARCHAR(40) NOT NULL UNIQUE,
  customer VARCHAR(160) NOT NULL,
  category VARCHAR(100) NOT NULL,
  request_type VARCHAR(80) NOT NULL,
  target_date DATE NULL,
  customer_style VARCHAR(160) NOT NULL DEFAULT '',
  priority ENUM('Normal','High','Critical') NOT NULL DEFAULT 'Normal',
  description TEXT NULL,
  approval_comment TEXT NULL,
  checklist JSON NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'Draft',
  approvals JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_npd_status (status),
  INDEX idx_npd_customer (customer)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS npd_request_images (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  npd_request_id BIGINT UNSIGNED NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  image_data MEDIUMBLOB NOT NULL,
  view_type VARCHAR(100) NOT NULL DEFAULT 'Reference',
  version_number INT UNSIGNED NOT NULL DEFAULT 1,
  uploaded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_npd_request_images_request
    FOREIGN KEY (npd_request_id) REFERENCES npd_requests(id)
    ON DELETE CASCADE,
  INDEX idx_npd_image_request (npd_request_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
