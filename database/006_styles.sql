-- Style & Colourways: style development records, colourway library (image BLOBs), and style attributes.
-- Run against the shoeberry_erp database.

CREATE TABLE IF NOT EXISTS styles (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  style_number VARCHAR(60) NOT NULL UNIQUE,
  style_name VARCHAR(200) NOT NULL,
  brand VARCHAR(200) NOT NULL DEFAULT '',
  last_fit_reference VARCHAR(120) NOT NULL DEFAULT '',
  size_range VARCHAR(120) NOT NULL DEFAULT '',
  construction VARCHAR(120) NOT NULL DEFAULT '',
  style_notes TEXT NULL,
  -- Style attributes checklist stored as JSON booleans keyed by attribute label.
  attributes JSON NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'In Progress',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_styles_brand (brand),
  INDEX idx_styles_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS style_colourways (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  style_id BIGINT UNSIGNED NOT NULL,
  colourway_code VARCHAR(60) NOT NULL,
  colourway_name VARCHAR(200) NOT NULL,
  colour_reference VARCHAR(200) NOT NULL DEFAULT '',
  status VARCHAR(40) NOT NULL DEFAULT 'Pending',
  file_name VARCHAR(255) NULL,
  mime_type VARCHAR(100) NULL,
  image_data MEDIUMBLOB NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_colourway_style FOREIGN KEY (style_id) REFERENCES styles(id) ON DELETE CASCADE,
  INDEX idx_colourway_style (style_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
