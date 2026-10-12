-- Shoeberry ERP v4: sample seed data for the 16 PLM master forms
-- Target database: shoeberry_erp
-- Safe to rerun: unique codes / user IDs are updated rather than duplicated.
-- Run database/004_master_form_fields.sql first, after correcting its user-role table definition if needed.
USE shoeberry_erp;

-- PED Setup
INSERT INTO plm_ped_setup (code,name,business_unit,status,effective_from,additional_rules) VALUES
('PED-FOOTWEAR','Footwear Product Engineering','Footwear','Active','2026-01-01','Use for all new footwear development projects.'),
('PED-SANDAL','Sandal Development Setup','Open Footwear','Active','2026-01-01','Confirm sole and strap material availability before sample kickoff.'),
('PED-ARCHIVE','Legacy Development Setup','Legacy','Inactive','2025-01-01','Inactive for new projects; retained for reference.')
ON DUPLICATE KEY UPDATE name=VALUES(name),business_unit=VALUES(business_unit),status=VALUES(status),effective_from=VALUES(effective_from),additional_rules=VALUES(additional_rules);

-- Customer / Brand
INSERT INTO plm_customer_brand (code,name,customer_style_numbering_rule,status,effective_from,additional_rules) VALUES
('CUS-URBAN','UrbanStep','US-{SEASON}-{STYLE}-{COLOR}','Active','2026-01-01','Style number must be approved by customer merchandising.'),
('CUS-TRAIL','TrailWorks','TW-{CATEGORY}-{YEAR}-{STYLE}','Active','2026-01-01','Include fit and wear-test approval before confirmation.'),
('CUS-CLASSIC','Classic Leather Co.','CLC-{STYLE}-{COLOR}-{REV}','Active','2026-01-01','Revision suffix required for every approved change.')
ON DUPLICATE KEY UPDATE name=VALUES(name),customer_style_numbering_rule=VALUES(customer_style_numbering_rule),status=VALUES(status),effective_from=VALUES(effective_from),additional_rules=VALUES(additional_rules);

-- Material / Components
INSERT INTO plm_material_components (code,description,image_swatch_reference,status,effective_from,additional_rules) VALUES
('MAT-MESH-POLY','Breathable polyester upper mesh','SWATCH-MESH-001','Active','2026-01-01','Confirm shade under daylight before bulk approval.'),
('MAT-LEATHER-FG','Full-grain leather, 1.4-1.6 mm','SWATCH-LTH-014','Active','2026-01-01','Check thickness, colour consistency and surface defects.'),
('MAT-RUBBER-OUT','Abrasion-resistant rubber outsole compound','SWATCH-RUB-020','Active','2026-01-01','Attach abrasion and slip test results.'),
('MAT-EVA-MID','Compression-moulded EVA midsole','SWATCH-EVA-006','Active','2026-01-01','Check hardness and compression set.')
ON DUPLICATE KEY UPDATE description=VALUES(description),image_swatch_reference=VALUES(image_swatch_reference),status=VALUES(status),effective_from=VALUES(effective_from),additional_rules=VALUES(additional_rules);

-- NPD Stage
INSERT INTO plm_npd_stages (code,name,`sequence`,status,effective_from,additional_rules) VALUES
('STG-BRIEF','Product Brief',1,'Active','2026-01-01','Approved brief required to start development.'),
('STG-DESIGN','Design & Material Selection',2,'Active','2026-01-01','Confirm material and colourway references.'),
('STG-PROTOTYPE','Prototype Sample',3,'Active','2026-01-01','Record fit comments and pattern revisions.'),
('STG-WEARTEST','Wear Test & Validation',4,'Active','2026-01-01','Required tests must pass before approval.'),
('STG-PP','Pre-Production Approval',5,'Active','2026-01-01','Signed sample and specification sheet required.'),
('STG-CLOSED','Released / Closed',6,'Active','2026-01-01','Archive final approved documents.')
ON DUPLICATE KEY UPDATE name=VALUES(name),`sequence`=VALUES(`sequence`),status=VALUES(status),effective_from=VALUES(effective_from),additional_rules=VALUES(additional_rules);

-- Sample Type
INSERT INTO plm_sample_types (code,description,default_quantity_pairs,status,effective_from,additional_rules) VALUES
('SMP-PROTO','Prototype sample',2,'Active','2026-01-01','One pair for fit review and one reference pair.'),
('SMP-FIT','Fit approval sample',3,'Active','2026-01-01','Include requested fit sizes.'),
('SMP-SALES','Salesman sample',6,'Active','2026-01-01','Confirm size assortment with customer.'),
('SMP-PP','Pre-production sample',2,'Active','2026-01-01','Must match approved materials and construction.'),
('SMP-TEST','Laboratory test sample',3,'Active','2026-01-01','Quantity may be adjusted to the laboratory test plan.')
ON DUPLICATE KEY UPDATE description=VALUES(description),default_quantity_pairs=VALUES(default_quantity_pairs),status=VALUES(status),effective_from=VALUES(effective_from),additional_rules=VALUES(additional_rules);

-- NPD Activity
INSERT INTO plm_npd_activities (code,name,standard_lead_time_days,status,effective_from,additional_rules) VALUES
('ACT-BRIEF','Review product brief',2,'Active','2026-01-01','Resolve missing requirements before design starts.'),
('ACT-MATERIAL','Material sourcing and confirmation',7,'Active','2026-01-01','Lead time excludes supplier shutdowns.'),
('ACT-PATTERN','Pattern development',5,'Active','2026-01-01','Log pattern revision on every iteration.'),
('ACT-SAMPLE','Sample making',7,'Active','2026-01-01','Start after materials and pattern are available.'),
('ACT-TEST','Laboratory testing',10,'Active','2026-01-01','Actual duration depends on test standard.'),
('ACT-APPROVAL','Customer sample approval',5,'Active','2026-01-01','Track customer feedback and approval date.')
ON DUPLICATE KEY UPDATE name=VALUES(name),standard_lead_time_days=VALUES(standard_lead_time_days),status=VALUES(status),effective_from=VALUES(effective_from),additional_rules=VALUES(additional_rules);

-- Department / Team
INSERT INTO plm_department_teams (code,name,department_head,status,effective_from,additional_rules) VALUES
('DEPT-DESIGN','Footwear Design','A. Rahman','Active','2026-01-01','Owns design brief and concept approvals.'),
('DEPT-DEV','Product Development','S. Kumar','Active','2026-01-01','Coordinates samples, patterns and customer comments.'),
('DEPT-MATERIAL','Material Engineering','P. Nair','Active','2026-01-01','Maintains material specifications and swatches.'),
('DEPT-QUALITY','Quality & Testing','M. Iqbal','Active','2026-01-01','Maintains test plans and validation evidence.'),
('DEPT-PROD','Production Engineering','R. Prakash','Active','2026-01-01','Reviews construction feasibility and operation sequence.')
ON DUPLICATE KEY UPDATE name=VALUES(name),department_head=VALUES(department_head),status=VALUES(status),effective_from=VALUES(effective_from),additional_rules=VALUES(additional_rules);

-- User / Role master (sample employee records; not login credentials)
-- The table uses user_id as its unique key; this is the correct key for the fields in the UI/API.
CREATE TABLE IF NOT EXISTS plm_user_role_master (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id VARCHAR(500) NOT NULL,
  employee_name VARCHAR(500) NOT NULL,
  department VARCHAR(500) NULL,
  status ENUM('Active','Inactive') NOT NULL DEFAULT 'Active',
  effective_from DATE NULL,
  additional_rules TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_user_id (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO plm_user_role_master (user_id,employee_name,department,status,effective_from,additional_rules) VALUES
('EMP-1001','A. Rahman','Footwear Design','Active','2026-01-01','Sample data only; assign application permissions separately.'),
('EMP-1002','S. Kumar','Product Development','Active','2026-01-01','Sample data only; assign application permissions separately.'),
('EMP-1003','P. Nair','Material Engineering','Active','2026-01-01','Sample data only; assign application permissions separately.'),
('EMP-1004','M. Iqbal','Quality & Testing','Active','2026-01-01','Sample data only; assign application permissions separately.'),
('EMP-1005','R. Prakash','Production Engineering','Inactive','2025-06-01','Inactive sample employee record.')
ON DUPLICATE KEY UPDATE employee_name=VALUES(employee_name),department=VALUES(department),status=VALUES(status),effective_from=VALUES(effective_from),additional_rules=VALUES(additional_rules);

-- Approval Matrix (no code column in this table; repeated workflows are allowed for levels)
INSERT INTO plm_approval_matrix (workflow,approval_level,approver_role,status,effective_from,additional_rules) VALUES
('Sample Approval',1,'Product Development Lead','Active','2026-01-01','Review sample construction and measurements.'),
('Sample Approval',2,'Customer / Brand Approver','Active','2026-01-01','Customer sign-off required for release.'),
('Material Approval',1,'Material Engineer','Active','2026-01-01','Verify specification, shade and supplier documents.'),
('Material Approval',2,'Quality Manager','Active','2026-01-01','Confirm required test reports are accepted.'),
('Pre-Production Release',1,'Production Engineering Lead','Active','2026-01-01','Confirm production readiness.'),
('Pre-Production Release',2,'NPD Manager','Active','2026-01-01','Final release authorization.')
ON DUPLICATE KEY UPDATE approver_role=VALUES(approver_role),status=VALUES(status),effective_from=VALUES(effective_from),additional_rules=VALUES(additional_rules);

-- Size Range
INSERT INTO plm_size_ranges (code,sizing_system,size_values_grading_chart,status,effective_from,additional_rules) VALUES
('SIZE-EU-36-46','EU','36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46','Active','2026-01-01','Confirm grading increments with the approved last.'),
('SIZE-UK-3-12','UK','3, 4, 5, 6, 7, 8, 9, 10, 11, 12','Active','2026-01-01','Use UK adult sizing chart approved by the customer.'),
('SIZE-US-M-5-13','US Men','5, 6, 7, 8, 9, 10, 11, 12, 13','Active','2026-01-01','Verify conversion to last length before sample making.'),
('SIZE-US-W-5-11','US Women','5, 6, 7, 8, 9, 10, 11','Active','2026-01-01','Use women-specific fit and grading rules.')
ON DUPLICATE KEY UPDATE sizing_system=VALUES(sizing_system),size_values_grading_chart=VALUES(size_values_grading_chart),status=VALUES(status),effective_from=VALUES(effective_from),additional_rules=VALUES(additional_rules);

-- Colourway
INSERT INTO plm_colourways (code,name,colour_reference_pantone,status,effective_from,additional_rules) VALUES
('CW-BLK','Black','Pantone Black C','Active','2026-01-01','Approve material shade under standard lighting.'),
('CW-WHT','White','Pantone 11-0601 TCX','Active','2026-01-01','Check yellowing and shade consistency.'),
('CW-NVY','Navy','Pantone 19-3923 TCX','Active','2026-01-01','Match upper, lining and trim as a coordinated set.'),
('CW-GRY','Grey','Pantone 17-0000 TCX','Active','2026-01-01','Record shade variation limits.'),
('CW-TAN','Tan','Pantone 16-1334 TCX','Active','2026-01-01','For leather, confirm finish and batch consistency.'),
('CW-RED','Red','Pantone 18-1664 TCX','Inactive','2025-06-01','Inactive example retained for historical styles.')
ON DUPLICATE KEY UPDATE name=VALUES(name),colour_reference_pantone=VALUES(colour_reference_pantone),status=VALUES(status),effective_from=VALUES(effective_from),additional_rules=VALUES(additional_rules);

-- Construction / Process
INSERT INTO plm_construction_processes (code,construction_type,operation_sequence,status,effective_from,additional_rules) VALUES
('CONST-CEMENT','Cemented','Upper closing > Lasting > Roughing > Cementing > Sole pressing > Finishing','Active','2026-01-01','Verify adhesive compatibility and press parameters.'),
('CONST-STROBEL','Strobel','Upper closing > Strobel stitching > Lasting > Sole bonding > Finishing','Active','2026-01-01','Inspect strobel seam and lasting tension.'),
('CONST-INJ','Direct injection','Upper preparation > Lasting > Mould setup > Injection > Cooling > Finishing','Active','2026-01-01','Confirm mould temperature and injection settings.'),
('CONST-VULC','Vulcanized','Upper assembly > Sole preparation > Assembly > Vulcanization > Finishing','Active','2026-01-01','Follow validated time and temperature profile.')
ON DUPLICATE KEY UPDATE construction_type=VALUES(construction_type),operation_sequence=VALUES(operation_sequence),status=VALUES(status),effective_from=VALUES(effective_from),additional_rules=VALUES(additional_rules);

-- Test Standard
INSERT INTO plm_test_standards (code,name,acceptance_criteria,status,effective_from,additional_rules) VALUES
('TEST-FLEX','Sole flex resistance','No visible cracking after the agreed flex cycle count.','Active','2026-01-01','Use the customer-approved test method and cycle count.'),
('TEST-BOND','Sole bond strength','Bond strength meets the approved product specification.','Active','2026-01-01','Record force, failure mode and test location.'),
('TEST-ABRASION','Outsole abrasion resistance','Abrasion loss is within the approved material specification.','Active','2026-01-01','Use specified load, wheel and test duration.'),
('TEST-COLOUR','Colour fastness','Colour transfer and change meet agreed acceptance grades.','Active','2026-01-01','Test upper, lining and any contrasting materials.'),
('TEST-SLIP','Slip resistance','Results meet the applicable customer / market requirement.','Active','2026-01-01','Define surface and wet/dry condition in the test plan.')
ON DUPLICATE KEY UPDATE name=VALUES(name),acceptance_criteria=VALUES(acceptance_criteria),status=VALUES(status),effective_from=VALUES(effective_from),additional_rules=VALUES(additional_rules);

-- Supplier
INSERT INTO plm_supplier_master (code,name,approved_material_categories,status,effective_from,additional_rules) VALUES
('SUP-001','Northstar Textile Mills','Mesh; lining textile; recycled polyester','Active','2026-01-01','Collect current material declarations and shade standards.'),
('SUP-002','Prime Leather Works','Full-grain leather; split leather; suede','Active','2026-01-01','Verify traceability and restricted-substance documents.'),
('SUP-003','FlexRubber Industries','Rubber compounds; outsole sheets','Active','2026-01-01','Keep compound specification and test certificates current.'),
('SUP-004','EVA Formtech','EVA midsole; foam inserts','Active','2026-01-01','Confirm hardness, density and compression-set values.'),
('SUP-005','Trimline Components','Laces; eyelets; hooks; labels','Inactive','2025-01-01','Inactive example supplier; do not use for new sourcing.')
ON DUPLICATE KEY UPDATE name=VALUES(name),approved_material_categories=VALUES(approved_material_categories),status=VALUES(status),effective_from=VALUES(effective_from),additional_rules=VALUES(additional_rules);

-- Unit of Measure
INSERT INTO plm_uom_master (code,description,conversion_factor,status,effective_from,additional_rules) VALUES
('PAIR','Pair',1.0000,'Active','2026-01-01','Base unit for footwear quantities.'),
('PRS-DOZ','Dozen pairs',12.0000,'Active','2026-01-01','Conversion factor expressed as pairs per unit.'),
('M','Metre',1.0000,'Active','2026-01-01','Use for material sold by length.'),
('CM','Centimetre',0.0100,'Active','2026-01-01','Conversion factor to metres.'),
('KG','Kilogram',1.0000,'Active','2026-01-01','Use for compound and bulk material weights.'),
('G','Gram',0.0010,'Active','2026-01-01','Conversion factor to kilograms.'),
('PCS','Piece',1.0000,'Active','2026-01-01','Use for individual components.')
ON DUPLICATE KEY UPDATE description=VALUES(description),conversion_factor=VALUES(conversion_factor),status=VALUES(status),effective_from=VALUES(effective_from),additional_rules=VALUES(additional_rules);

-- Document Type
INSERT INTO plm_document_types (code,document_type,mandatory_at_stage,status,effective_from,additional_rules) VALUES
('DOC-BRIEF','Product brief','Product Brief','Active','2026-01-01','Required before design work begins.'),
('DOC-SPEC','Technical specification','Prototype Sample','Active','2026-01-01','Include materials, measurements and construction.'),
('DOC-MATERIAL','Material specification / SDS','Design & Material Selection','Active','2026-01-01','Attach current supplier document where applicable.'),
('DOC-TEST','Laboratory test report','Wear Test & Validation','Active','2026-01-01','Report must identify sample and test method.'),
('DOC-APPROVAL','Customer approval record','Pre-Production Approval','Active','2026-01-01','Keep approval date and approved revision.'),
('DOC-PHOTO','Approved sample photographs','Prototype Sample','Active','2026-01-01','Include top, side, outsole and detail views.')
ON DUPLICATE KEY UPDATE document_type=VALUES(document_type),mandatory_at_stage=VALUES(mandatory_at_stage),status=VALUES(status),effective_from=VALUES(effective_from),additional_rules=VALUES(additional_rules);

-- Quick verification: record counts for each master table
SELECT 'PED Setup' AS master_name, COUNT(*) AS records FROM plm_ped_setup
UNION ALL SELECT 'Customer / Brand', COUNT(*) FROM plm_customer_brand
UNION ALL SELECT 'Material / Components', COUNT(*) FROM plm_material_components
UNION ALL SELECT 'NPD Stage', COUNT(*) FROM plm_npd_stages
UNION ALL SELECT 'Sample Type', COUNT(*) FROM plm_sample_types
UNION ALL SELECT 'NPD Activity', COUNT(*) FROM plm_npd_activities
UNION ALL SELECT 'Department / Team', COUNT(*) FROM plm_department_teams
UNION ALL SELECT 'User / Role', COUNT(*) FROM plm_user_role_master
UNION ALL SELECT 'Approval Matrix', COUNT(*) FROM plm_approval_matrix
UNION ALL SELECT 'Size Range', COUNT(*) FROM plm_size_ranges
UNION ALL SELECT 'Colourway', COUNT(*) FROM plm_colourways
UNION ALL SELECT 'Construction / Process', COUNT(*) FROM plm_construction_processes
UNION ALL SELECT 'Test Standard', COUNT(*) FROM plm_test_standards
UNION ALL SELECT 'Supplier', COUNT(*) FROM plm_supplier_master
UNION ALL SELECT 'Unit of Measure', COUNT(*) FROM plm_uom_master
UNION ALL SELECT 'Document Type', COUNT(*) FROM plm_document_types;
