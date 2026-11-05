-- Testing & QC: a QC result per sample reference + test standard.
-- Run against the shoeberry_erp database. Safe to re-run.

CREATE TABLE IF NOT EXISTS testing_qc_results (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  sample_reference VARCHAR(120) NOT NULL,
  test_standard VARCHAR(200) NOT NULL DEFAULT '',
  result VARCHAR(40) NOT NULL DEFAULT 'Pending test',  -- 'Pass' | 'Pending test' | 'Fail / rework required'
  observations TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_testing_qc_result (result),
  INDEX idx_testing_qc_sample (sample_reference)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
