const express = require("express");
const bcrypt = require("bcryptjs");
const { getDb } = require("../db/database");
const { authenticate, authorize } = require("../middleware/auth");
const { validateUser } = require("../validators");

const router = express.Router();

// All /users routes require authentication + admin role
router.use(authenticate, authorize("admin"));

const SAFE_COLS = "id, name, email, role, status, created_at";

// GET /users — list all users
router.get("/", (req, res) => {
  const users = getDb().prepare(`SELECT ${SAFE_COLS} FROM users ORDER BY created_at DESC`).all();
  res.json({ users });
});

// GET /users/:id
router.get("/:id", (req, res) => {
  const user = getDb()
    .prepare(`SELECT ${SAFE_COLS} FROM users WHERE id = ?`)
    .get(req.params.id);
  if (!user) return res.status(404).json({ error: "User not found" });
  res.json({ user });
});

// POST /users — admin creates a user with any role
router.post("/", (req, res) => {
  const errors = validateUser(req.body, true);
  if (errors) return res.status(400).json({ errors });

  const { name, email, password, role } = req.body;
  const hashed = bcrypt.hashSync(password, 10);

  try {
    const result = getDb()
      .prepare("INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)")
      .run(name.trim(), email.toLowerCase().trim(), hashed, role);

    const user = getDb()
      .prepare(`SELECT ${SAFE_COLS} FROM users WHERE id = ?`)
      .get(result.lastInsertRowid);

    res.status(201).json({ user });
  } catch (err) {
    if (err.message.includes("UNIQUE")) {
      return res.status(409).json({ error: "Email already registered" });
    }
    throw err;
  }
});

// PATCH /users/:id — update name, email, role, status
router.patch("/:id", (req, res) => {
  const errors = validateUser(req.body, false);
  if (errors) return res.status(400).json({ errors });

  const user = getDb().prepare("SELECT id FROM users WHERE id = ?").get(req.params.id);
  if (!user) return res.status(404).json({ error: "User not found" });

  // Prevent an admin from accidentally stripping their own admin role
  if (
    +req.params.id === req.user.id &&
    req.body.role &&
    req.body.role !== "admin"
  ) {
    return res.status(400).json({ error: "Cannot demote your own account" });
  }

  const allowed = ["name", "email", "role", "status"];
  const fields = Object.keys(req.body).filter((k) => allowed.includes(k));
  if (!fields.length) return res.status(400).json({ error: "No valid fields provided" });

  const setParts = fields.map((f) => `${f} = ?`).join(", ");
  const values = fields.map((f) => {
    if (f === "email") return req.body[f].toLowerCase().trim();
    if (f === "name") return req.body[f].trim();
    return req.body[f];
  });

  getDb()
    .prepare(`UPDATE users SET ${setParts} WHERE id = ?`)
    .run(...values, req.params.id);

  const updated = getDb()
    .prepare(`SELECT ${SAFE_COLS} FROM users WHERE id = ?`)
    .get(req.params.id);
  res.json({ user: updated });
});

// DELETE /users/:id — hard delete; prevent self-deletion
router.delete("/:id", (req, res) => {
  if (+req.params.id === req.user.id) {
    return res.status(400).json({ error: "Cannot delete your own account" });
  }
  const result = getDb().prepare("DELETE FROM users WHERE id = ?").run(req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: "User not found" });
  res.status(204).send();
});

module.exports = router;
