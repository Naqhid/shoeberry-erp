-- Sample Planning: planning record per NPD request + style, with ordered activities.
-- Matches backend/src/routes/samplePlanning.ts. Run against the shoeberry_erp database.

CREATE TABLE IF NOT EXISTS sample_plans (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  npd_request_id BIGINT UNSIGNED NOT NULL,
  style_id BIGINT UNSIGNED NOT NULL,
  sample_stage VARCHAR(80) NOT NULL DEFAULT 'Proto 1',
  responsible_developer VARCHAR(200) NOT NULL DEFAULT '',
  planned_completion_date DATE NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_sample_plan_request_style (npd_request_id, style_id),
  CONSTRAINT fk_sample_plan_request FOREIGN KEY (npd_request_id) REFERENCES npd_requests(id) ON DELETE CASCADE,
  CONSTRAINT fk_sample_plan_style FOREIGN KEY (style_id) REFERENCES styles(id) ON DELETE CASCADE,
  INDEX idx_sample_plan_request (npd_request_id),
  INDEX idx_sample_plan_style (style_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sample_plan_activities (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  sample_plan_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(200) NOT NULL,
  department VARCHAR(160) NOT NULL DEFAULT '',
  owner VARCHAR(160) NOT NULL DEFAULT '',
  due_date DATE NULL,
  status ENUM('Not Started','In Progress','Completed','Blocked') NOT NULL DEFAULT 'Not Started',
  sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_sample_plan_activity_plan FOREIGN KEY (sample_plan_id) REFERENCES sample_plans(id) ON DELETE CASCADE,
  INDEX idx_sample_plan_activity_plan (sample_plan_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
