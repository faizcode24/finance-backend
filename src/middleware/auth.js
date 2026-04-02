const jwt = require("jsonwebtoken");
const { getDb } = require("../db/database");

const JWT_SECRET = process.env.JWT_SECRET || "dev-secret-change-in-production";

/**
 * Verifies the Bearer token and attaches req.user = { id, email, role, status }.
 * Returns 401 if missing/invalid, 403 if user is inactive.
 */
function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Authentication required" });
  }

  const token = authHeader.slice(7);
  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET);
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }

  // Re-check user status on each request (admin may have deactivated the account)
  const user = getDb()
    .prepare("SELECT id, name, email, role, status FROM users WHERE id = ?")
    .get(payload.sub);

  if (!user) return res.status(401).json({ error: "User not found" });
  if (user.status === "inactive") return res.status(403).json({ error: "Account is inactive" });

  req.user = user;
  next();
}

/**
 * Factory: returns middleware that allows only the listed roles.
 * Usage: authorize("admin", "analyst")
 */
function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: "Authentication required" });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. Required role: ${roles.join(" or ")}`,
      });
    }
    next();
  };
}

function signToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role },
    JWT_SECRET,
    { expiresIn: "8h" }
  );
}

module.exports = { authenticate, authorize, signToken };
