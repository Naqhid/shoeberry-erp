// @ts-nocheck
import jwt from "jsonwebtoken";

export const JWT_SECRET = process.env.JWT_SECRET || "shoeberry-dev-secret-change-me";
const JWT_EXPIRES = "8h";

export type AuthUser = {
  id: number;
  username: string;
  employeeName: string;
  roleName: string;
  isAdmin: boolean;
  canApprove: boolean;
};

export function signToken(user: AuthUser): string {
  return jwt.sign(user, JWT_SECRET, { expiresIn: JWT_EXPIRES });
}

// Express middleware: require a valid Bearer token. Attaches req.user.
export function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Authentication required." });
  try {
    req.user = jwt.verify(token, JWT_SECRET) as AuthUser;
    next();
  } catch {
    res.status(401).json({ error: "Session expired or invalid. Please sign in again." });
  }
}

// Express middleware: require an admin user. Use after requireAuth.
export function requireAdmin(req, res, next) {
  if (!req.user?.isAdmin) return res.status(403).json({ error: "Administrator access required." });
  next();
}
