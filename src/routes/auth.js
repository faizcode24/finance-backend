const express = require("express");
const bcrypt = require("bcryptjs");
const { getDb } = require("../db/database");
const { signToken, authenticate } = require("../middleware/auth");
const { validateLogin, validateUser } = require("../validators");

const router = express.Router();

// POST /auth/login
router.post("/login", (req, res) => {
  const errors = validateLogin(req.body);
  if (errors) return res.status(400).json({ errors });

  const { email, password } = req.body;
  const user = getDb()
    .prepare("SELECT * FROM users WHERE email = ?")
    .get(email.toLowerCase().trim());

  if (!user || !bcrypt.compareSync(password, user.password)) {
    return res.status(401).json({ error: "Invalid email or password" });
  }
  if (user.status === "inactive") {
    return res.status(403).json({ error: "Account is inactive" });
  }

  const token = signToken(user);
  res.json({
    token,
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
  });
});

// POST /auth/register  — creates a 'viewer' by default; admins can set roles via /users
router.post("/register", (req, res) => {
  const body = { ...req.body, role: "viewer" }; // force viewer on self-register
  const errors = validateUser(body, true);
  if (errors) return res.status(400).json({ errors });

  const { name, email, password } = body;
  const hashed = bcrypt.hashSync(password, 10);

  try {
    const result = getDb()
      .prepare("INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, 'viewer')")
      .run(name.trim(), email.toLowerCase().trim(), hashed);

    const user = getDb()
      .prepare("SELECT id, name, email, role FROM users WHERE id = ?")
      .get(result.lastInsertRowid);

    res.status(201).json({ token: signToken(user), user });
  } catch (err) {
    if (err.message.includes("UNIQUE")) {
      return res.status(409).json({ error: "Email already registered" });
    }
    throw err;
  }
});

// GET /auth/me — returns the current user's profile
router.get("/me", authenticate, (req, res) => {
  res.json({ user: req.user });
});

module.exports = router;
