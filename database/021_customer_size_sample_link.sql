-- Adds: customer on tech packs, size + customer on sample production entries,
-- and a link from Testing & QC results to the sample production entry (sample order).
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

CALL add_col_if_missing('tech_packs', 'customer',
  "ALTER TABLE tech_packs ADD COLUMN customer VARCHAR(200) NOT NULL DEFAULT '' AFTER style_id");
CALL add_col_if_missing('sample_production_entries', 'customer',
  "ALTER TABLE sample_production_entries ADD COLUMN customer VARCHAR(200) NOT NULL DEFAULT '' AFTER sample_order");
CALL add_col_if_missing('sample_production_entries', 'size',
  "ALTER TABLE sample_production_entries ADD COLUMN size VARCHAR(120) NOT NULL DEFAULT '' AFTER customer");
CALL add_col_if_missing('testing_qc_results', 'sample_production_id',
  "ALTER TABLE testing_qc_results ADD COLUMN sample_production_id BIGINT UNSIGNED NULL AFTER id");

DROP PROCEDURE IF EXISTS add_col_if_missing;
