-- Approval status + chain for BOM / BOT main-content records, so the saved list
-- at the bottom of each page can show an approval status and feed Approvals & Release.
-- Run against the shoeberry_erp database. Safe to re-run.

SET @has_appr_status := (SELECT COUNT(*) FROM information_schema.columns
                         WHERE table_schema = DATABASE() AND table_name = 'bom_headers' AND column_name = 'approval_status');
SET @ddl := IF(@has_appr_status = 0,
               'ALTER TABLE bom_headers ADD COLUMN approval_status VARCHAR(40) NOT NULL DEFAULT ''Draft'' AFTER status',
               'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_approvals := (SELECT COUNT(*) FROM information_schema.columns
                       WHERE table_schema = DATABASE() AND table_name = 'bom_headers' AND column_name = 'approvals');
SET @ddl := IF(@has_approvals = 0,
               'ALTER TABLE bom_headers ADD COLUMN approvals JSON NULL AFTER approval_status',
               'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
