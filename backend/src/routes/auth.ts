// @ts-nocheck
import { Router } from "express";
import bcrypt from "bcryptjs";
import { pool } from "../db.js";
import { requireAuth, signToken } from "../auth.js";

const router = Router();

function toAuthUser(row) {
  return {
    id: row.id,
    username: row.username,
    employeeName: row.employee_name,
    roleName: row.role_name,
    isAdmin: !!row.is_admin,
    canApprove: !!row.can_approve,
  };
}

// POST /api/auth/login { username, password }
router.post("/login", async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !password) return res.status(400).json({ error: "Username and password are required." });

    const [rows] = await pool.query(
      `SELECT u.*, r.is_admin, r.can_approve
       FROM plm_users u LEFT JOIN plm_roles r ON r.id = u.role_id
       WHERE u.username = ? LIMIT 1`,
      [username]
    );
    const user = rows[0];
    if (!user || user.status !== "Active") return res.status(401).json({ error: "Invalid credentials or inactive account." });

    const ok = await bcrypt.compare(String(password), user.password_hash);
    if (!ok) return res.status(401).json({ error: "Invalid credentials." });

    await pool.execute("UPDATE plm_users SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?", [user.id]);

    const authUser = toAuthUser(user);
    const token = signToken(authUser);
    res.json({ token, user: authUser });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Login failed. Ensure the auth tables exist (run 004_auth_rbac.sql)." });
  }
});

// GET /api/auth/me — returns the current user from the token (fresh from DB).
router.get("/me", requireAuth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT u.*, r.is_admin, r.can_approve
       FROM plm_users u LEFT JOIN plm_roles r ON r.id = u.role_id
       WHERE u.id = ? LIMIT 1`,
      [req.user.id]
    );
    if (!rows.length || rows[0].status !== "Active") return res.status(401).json({ error: "Account not found or inactive." });
    res.json({ user: toAuthUser(rows[0]) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load current user." });
  }
});

export default router;
