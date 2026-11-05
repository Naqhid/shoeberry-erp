-- Customer Feedback: a review record per submitted sample (sample production entry).
-- Run against the shoeberry_erp database. Safe to re-run.

CREATE TABLE IF NOT EXISTS customer_feedback (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  production_entry_id BIGINT UNSIGNED NULL,
  sample_reference VARCHAR(160) NOT NULL DEFAULT '',
  decision VARCHAR(40) NOT NULL DEFAULT 'Under review',  -- 'Approved' | 'Under review' | 'Rejected / revision required'
  feedback_details TEXT NULL,
  follow_up_owner VARCHAR(200) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_feedback_entry FOREIGN KEY (production_entry_id) REFERENCES sample_production_entries(id) ON DELETE SET NULL,
  INDEX idx_feedback_decision (decision)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
