-- Link sample materials to a Style colourway so the Colour & Swatches tab can
-- source the colour reference and swatch from Style & Colourways.
-- Also records the submitted approval chain so saved materials can flow into
-- Approvals & Release. Safe to re-run.

-- style_id (optional link to styles.id)
SET @has_style := (SELECT COUNT(*) FROM information_schema.columns
                   WHERE table_schema = DATABASE() AND table_name = 'sample_materials' AND column_name = 'style_id');
SET @ddl := IF(@has_style = 0,
               'ALTER TABLE sample_materials ADD COLUMN style_id BIGINT UNSIGNED NULL AFTER status',
               'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- colourway_id (optional link to style_colourways.id)
SET @has_cw := (SELECT COUNT(*) FROM information_schema.columns
                WHERE table_schema = DATABASE() AND table_name = 'sample_materials' AND column_name = 'colourway_id');
SET @ddl := IF(@has_cw = 0,
               'ALTER TABLE sample_materials ADD COLUMN colourway_id BIGINT UNSIGNED NULL AFTER style_id',
               'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- colour_reference (denormalised colour / Pantone copied from the colourway)
SET @has_colour := (SELECT COUNT(*) FROM information_schema.columns
                    WHERE table_schema = DATABASE() AND table_name = 'sample_materials' AND column_name = 'colour_reference');
SET @ddl := IF(@has_colour = 0,
               'ALTER TABLE sample_materials ADD COLUMN colour_reference VARCHAR(200) NOT NULL DEFAULT '''' AFTER colourway_id',
               'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
