-- Tech Pack: one row per style revision, with the tech pack PDF stored as a BLOB.
-- Each revision records the approved tech specification revision it was built against.
-- Run against the shoeberry_erp database. Safe to re-run.

CREATE TABLE IF NOT EXISTS tech_packs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  style_id BIGINT UNSIGNED NOT NULL,
  revision INT UNSIGNED NOT NULL DEFAULT 1,
  tech_spec_id BIGINT UNSIGNED NULL,
  prepared_by VARCHAR(200) NOT NULL DEFAULT '',
  revision_notes TEXT NULL,
  -- Draft -> Submitted -> Pending Approval -> Approved -> Released, or Changes Required (editable again).
  status VARCHAR(40) NOT NULL DEFAULT 'Draft',
  pdf_name VARCHAR(255) NULL,
  pdf_mime VARCHAR(100) NULL,
  pdf_data MEDIUMBLOB NULL,
  approval_comment TEXT NULL,
  approvals JSON NULL,
  released_at TIMESTAMP NULL,
  released_by VARCHAR(200) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_tech_pack_style_revision (style_id, revision),
  CONSTRAINT fk_tech_pack_style FOREIGN KEY (style_id) REFERENCES styles(id) ON DELETE CASCADE,
  CONSTRAINT fk_tech_pack_spec FOREIGN KEY (tech_spec_id) REFERENCES tech_specifications(id) ON DELETE SET NULL,
  INDEX idx_tech_pack_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
