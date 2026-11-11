-- Adds a start_date to sample plan activities so the Reports & Analytics Gantt chart
-- can draw a bar from start_date to due_date. When start_date is null the chart falls
-- back to a single-day bar at due_date. Safe to re-run.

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

CALL add_col_if_missing('sample_plan_activities', 'start_date',
  "ALTER TABLE sample_plan_activities ADD COLUMN start_date DATE NULL AFTER owner");

DROP PROCEDURE IF EXISTS add_col_if_missing;
