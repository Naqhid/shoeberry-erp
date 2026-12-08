-- Adds cost per pair (INR) to BOM lines and lead time (days) to sample plan activities.
-- Safe to re-run.

DROP PROCEDURE IF EXISTS add_col_if_missing;
DELIMITER //
CREATE PROCEDURE add_col_if_missing(IN tbl VARCHAR(64), IN col VARCHAR(64), IN ddl TEXT)
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema = DATABASE() AND table_name = tbl AND column_name = col) THEN
    SET @s = ddl; PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
  END IF;
END //
DELIMITER ;

CALL add_col_if_missing('bom_lines', 'cost_per_pair',
  "ALTER TABLE bom_lines ADD COLUMN cost_per_pair DECIMAL(14,2) NOT NULL DEFAULT 0 AFTER uom");
CALL add_col_if_missing('sample_plan_activities', 'lead_time_days',
  "ALTER TABLE sample_plan_activities ADD COLUMN lead_time_days INT UNSIGNED NOT NULL DEFAULT 0 AFTER due_date");

DROP PROCEDURE IF EXISTS add_col_if_missing;
