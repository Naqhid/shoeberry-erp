-- Adds the defect/reject quantity captured when a QC result is Fail / rework required
-- or a customer feedback decision is Rejected / revision required.
-- fail_qty  : number of produced pairs that failed QC (must be <= produced pairs).
-- reject_qty: number of produced pairs rejected by the customer (must be <= produced pairs).
-- Safe to re-run: each column is only added if missing.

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

CALL add_col_if_missing('testing_qc_results', 'fail_qty',
  "ALTER TABLE testing_qc_results ADD COLUMN fail_qty INT UNSIGNED NOT NULL DEFAULT 0 AFTER result");
CALL add_col_if_missing('customer_feedback', 'reject_qty',
  "ALTER TABLE customer_feedback ADD COLUMN reject_qty INT UNSIGNED NOT NULL DEFAULT 0 AFTER decision");

DROP PROCEDURE IF EXISTS add_col_if_missing;
