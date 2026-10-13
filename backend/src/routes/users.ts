// @ts-nocheck
import { Router } from "express";
import bcrypt from "bcryptjs";
import { pool } from "../db.js";
import { requireAuth, requireAdmin } from "../auth.js";

const router = Router();

// All user/role management requires an authenticated admin.
router.use(requireAuth, requireAdmin);

const shapeUser = (row) => ({
  id: row.id,
  username: row.username,
  employeeName: row.employee_name,
  email: row.email,
  roleId: row.role_id,
  roleName: row.role_name,
  department: row.department,
  status: row.status,
  lastLoginAt: row.last_login_at,
  createdAt: row.created_at,
});

// ---- Roles ----
router.get("/roles", async (_req, res) => {
  try {
    const [rows] = await pool.query("SELECT * FROM plm_roles ORDER BY role_name");
    res.json(rows.map(r => ({ id: r.id, roleName: r.role_name, description: r.description, isAdmin: !!r.is_admin, canApprove: !!r.can_approve, status: r.status })));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load roles." });
  }
});

// ---- Users ----
router.get("/", async (req, res) => {
  try {
    const search = String(req.query.search || "").trim();
    const params = [];
    let where = "";
    if (search) {
      where = "WHERE u.username LIKE ? OR u.employee_name LIKE ? OR u.role_name LIKE ? OR u.department LIKE ?";
      params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
    }
    const [rows] = await pool.query(`SELECT u.* FROM plm_users u ${where} ORDER BY u.id DESC`, params);
    res.json(rows.map(shapeUser));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load users." });
  }
});

router.post("/", async (req, res) => {
  try {
    const b = req.body || {};
    if (!b.username || !b.password || !b.employeeName || !b.roleId) {
      return res.status(400).json({ error: "Username, password, employee name and role are required." });
    }
    const [roleRows] = await pool.query("SELECT role_name FROM plm_roles WHERE id = ?", [b.roleId]);
    if (!roleRows.length) return res.status(400).json({ error: "Selected role does not exist." });
    const hash = await bcrypt.hash(String(b.password), 10);
    const [result] = await pool.execute(
      `INSERT INTO plm_users (username, password_hash, employee_name, email, role_id, role_name, department, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [b.username, hash, b.employeeName, b.email || null, b.roleId, roleRows[0].role_name, b.department || null, b.status || "Active"]
    );
    const [rows] = await pool.query("SELECT * FROM plm_users WHERE id = ?", [result.insertId]);
    res.status(201).json(shapeUser(rows[0]));
  } catch (error) {
    console.error(error);
    res.status(error.code === "ER_DUP_ENTRY" ? 409 : 500).json({
      error: error.code === "ER_DUP_ENTRY" ? "Username already exists." : "Could not create user."
    });
  }
});

router.put("/:id", async (req, res) => {
  try {
    const b = req.body || {};
    const [roleRows] = b.roleId ? await pool.query("SELECT role_name FROM plm_roles WHERE id = ?", [b.roleId]) : [[]];
    const roleName = roleRows[0]?.role_name;

    // Build dynamic update; only re-hash password when a new one is provided.
    const sets = ["employee_name=?", "email=?", "department=?", "status=?"];
    const params = [b.employeeName, b.email || null, b.department || null, b.status || "Active"];
    if (b.username) { sets.push("username=?"); params.push(String(b.username).trim()); }
    if (b.roleId && roleName) { sets.push("role_id=?", "role_name=?"); params.push(b.roleId, roleName); }
    if (b.password) { sets.push("password_hash=?"); params.push(await bcrypt.hash(String(b.password), 10)); }
    params.push(req.params.id);

    const [result] = await pool.execute(`UPDATE plm_users SET ${sets.join(", ")} WHERE id=?`, params);
    if (!result.affectedRows) return res.status(404).json({ error: "User not found." });
    const [rows] = await pool.query("SELECT * FROM plm_users WHERE id = ?", [req.params.id]);
    res.json(shapeUser(rows[0]));
  } catch (error) {
    console.error(error);
    res.status(error.code === "ER_DUP_ENTRY" ? 409 : 500).json({
      error: error.code === "ER_DUP_ENTRY" ? "Username already exists." : "Could not update user."
    });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    // Prevent an admin from deleting their own account.
    if (Number(req.params.id) === Number(req.user.id)) return res.status(400).json({ error: "You cannot delete your own account." });
    const [result] = await pool.execute("DELETE FROM plm_users WHERE id = ?", [req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ error: "User not found." });
    res.status(204).send();
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not delete user." });
  }
});

export default router;
