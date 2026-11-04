-- Tech Specification: one row per style revision. Approved revisions are locked by the API.
-- Run against the shoeberry_erp database. Safe to re-run.

CREATE TABLE IF NOT EXISTS tech_specifications (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  style_id BIGINT UNSIGNED NOT NULL,
  revision INT UNSIGNED NOT NULL DEFAULT 1,
  last_model_code VARCHAR(120) NOT NULL DEFAULT '',
  size_range VARCHAR(120) NOT NULL DEFAULT '',
  upper_material VARCHAR(200) NOT NULL DEFAULT '',
  sole_construction VARCHAR(120) NOT NULL DEFAULT '',
  -- Specification checklist: JSON booleans keyed by item key.
  checklist JSON NULL,
  engineering_notes TEXT NULL,
  -- Draft -> Submitted -> Pending Approval -> Approved, or Changes Required (editable again).
  status VARCHAR(40) NOT NULL DEFAULT 'Draft',
  approval_comment TEXT NULL,
  approvals JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_tech_spec_style_revision (style_id, revision),
  CONSTRAINT fk_tech_spec_style FOREIGN KEY (style_id) REFERENCES styles(id) ON DELETE CASCADE,
  INDEX idx_tech_spec_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
