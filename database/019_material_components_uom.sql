-- Adds a UOM to Material / Components master. Run against shoeberry_erp.
ALTER TABLE plm_material_components ADD COLUMN uom VARCHAR(80) NOT NULL DEFAULT '' AFTER description;
