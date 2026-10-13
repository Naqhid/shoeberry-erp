-- Auth & RBAC migration for Shoeberry ERP / TexNode PLM.
-- Run against the shoeberry_erp database.
-- Adds: plm_approval_matrix (was missing a CREATE), plm_roles, plm_users (login credentials).

-- ---------------------------------------------------------------------------
-- Approval matrix (the seed inserted rows but no CREATE existed previously).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS plm_approval_matrix (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  workflow VARCHAR(160) NOT NULL,
  approval_level INT UNSIGNED NOT NULL DEFAULT 1,
  approver_role VARCHAR(160) NOT NULL,
  status ENUM('Active','Inactive') NOT NULL DEFAULT 'Active',
  effective_from DATE NULL,
  additional_rules TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Roles catalogue. "is_admin" controls access to user management.
-- "can_approve" marks roles that participate in approval workflows.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS plm_roles (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  role_name VARCHAR(120) NOT NULL,
  description VARCHAR(400) NULL,
  is_admin TINYINT(1) NOT NULL DEFAULT 0,
  can_approve TINYINT(1) NOT NULL DEFAULT 0,
  status ENUM('Active','Inactive') NOT NULL DEFAULT 'Active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_role_name (role_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Application users with login credentials (bcrypt hash in password_hash).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS plm_users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(120) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  employee_name VARCHAR(200) NOT NULL,
  email VARCHAR(200) NULL,
  role_id BIGINT UNSIGNED NULL,
  role_name VARCHAR(120) NOT NULL,
  department VARCHAR(200) NULL,
  status ENUM('Active','Inactive') NOT NULL DEFAULT 'Active',
  last_login_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_username (username),
  CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES plm_roles(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Seed roles.
-- ---------------------------------------------------------------------------
INSERT INTO plm_roles (role_name, description, is_admin, can_approve, status) VALUES
('Administrator','Full access including user management',1,1,'Active'),
('Design Manager','Approves design stage of NPD requests',0,1,'Active'),
('PED Manager','Approves PED stage of NPD requests',0,1,'Active'),
('Commercial / Costing','Approves commercial / costing stage',0,1,'Active'),
('Viewer','Read-only access',0,0,'Active')
ON DUPLICATE KEY UPDATE description=VALUES(description), is_admin=VALUES(is_admin), can_approve=VALUES(can_approve), status=VALUES(status);

-- ---------------------------------------------------------------------------
-- Seed users. All seed passwords are: Passw0rd!
-- bcrypt hash below is for "Passw0rd!" (cost 10).
-- ---------------------------------------------------------------------------
INSERT INTO plm_users (username, password_hash, employee_name, email, role_id, role_name, department, status) VALUES
('admin', '$2b$10$ss73zqwVL2bWDl5BGyyoluVkIAPYlIcEDsBKgSTOZS7yiJeqSyqF.', 'System Administrator', 'admin@shoeberry.local', (SELECT id FROM plm_roles WHERE role_name='Administrator'), 'Administrator', 'IT', 'Active'),
('priya', '$2b$10$ss73zqwVL2bWDl5BGyyoluVkIAPYlIcEDsBKgSTOZS7yiJeqSyqF.', 'Priya S.', 'priya@shoeberry.local', (SELECT id FROM plm_roles WHERE role_name='Design Manager'), 'Design Manager', 'Footwear Design', 'Active'),
('arun', '$2b$10$ss73zqwVL2bWDl5BGyyoluVkIAPYlIcEDsBKgSTOZS7yiJeqSyqF.', 'Arun K.', 'arun@shoeberry.local', (SELECT id FROM plm_roles WHERE role_name='PED Manager'), 'PED Manager', 'Product Development', 'Active'),
('finance', '$2b$10$ss73zqwVL2bWDl5BGyyoluVkIAPYlIcEDsBKgSTOZS7yiJeqSyqF.', 'Finance Team', 'finance@shoeberry.local', (SELECT id FROM plm_roles WHERE role_name='Commercial / Costing'), 'Commercial / Costing', 'Finance', 'Active')
ON DUPLICATE KEY UPDATE employee_name=VALUES(employee_name), email=VALUES(email), role_id=VALUES(role_id), role_name=VALUES(role_name), department=VALUES(department), status=VALUES(status);
