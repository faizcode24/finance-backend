const express = require("express");
const { getDb } = require("../db/database");
const { authenticate, authorize } = require("../middleware/auth");
const { validateRecord, validateRecordFilters } = require("../validators");

const router = express.Router();

router.use(authenticate);

// ──────────────────────────────────────────────────────────
// GET /records — list with optional filters + pagination
//   Roles: viewer, analyst, admin
// ──────────────────────────────────────────────────────────
router.get("/", (req, res) => {
  const filterErrors = validateRecordFilters(req.query);
  if (filterErrors) return res.status(400).json({ errors: filterErrors });

  const {
    type,
    category,
    date_from,
    date_to,
    search,
    page = 1,
    limit = 20,
  } = req.query;

  const conditions = ["r.deleted = 0"];
  const params = [];

  if (type) { conditions.push("r.type = ?"); params.push(type); }
  if (category) { conditions.push("r.category LIKE ?"); params.push(`%${category}%`); }
  if (date_from) { conditions.push("r.date >= ?"); params.push(date_from); }
  if (date_to) { conditions.push("r.date <= ?"); params.push(date_to); }
  if (search) { conditions.push("(r.notes LIKE ? OR r.category LIKE ?)"); params.push(`%${search}%`, `%${search}%`); }

  const where = "WHERE " + conditions.join(" AND ");
  const offset = (+page - 1) * +limit;

  const total = getDb()
    .prepare(`SELECT COUNT(*) as n FROM records r ${where}`)
    .get(...params).n;

  const records = getDb()
    .prepare(`
      SELECT r.*, u.name as created_by_name
      FROM records r
      LEFT JOIN users u ON r.created_by = u.id
      ${where}
      ORDER BY r.date DESC, r.id DESC
      LIMIT ? OFFSET ?
    `)
    .all(...params, +limit, offset);

  res.json({
    records,
    pagination: {
      total,
      page: +page,
      limit: +limit,
      pages: Math.ceil(total / +limit),
    },
  });
});

// ──────────────────────────────────────────────────────────
// GET /records/:id
// ──────────────────────────────────────────────────────────
router.get("/:id", (req, res) => {
  const record = getDb()
    .prepare(`
      SELECT r.*, u.name as created_by_name
      FROM records r
      LEFT JOIN users u ON r.created_by = u.id
      WHERE r.id = ? AND r.deleted = 0
    `)
    .get(req.params.id);

  if (!record) return res.status(404).json({ error: "Record not found" });
  res.json({ record });
});

// ──────────────────────────────────────────────────────────
// POST /records — admin only
// ──────────────────────────────────────────────────────────
router.post("/", authorize("admin"), (req, res) => {
  const errors = validateRecord(req.body, true);
  if (errors) return res.status(400).json({ errors });

  const { amount, type, category, date, notes } = req.body;
  const result = getDb()
    .prepare(`
      INSERT INTO records (amount, type, category, date, notes, created_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `)
    .run(amount, type, category.trim(), date, notes?.trim() || null, req.user.id);

  const record = getDb()
    .prepare("SELECT * FROM records WHERE id = ?")
    .get(result.lastInsertRowid);

  res.status(201).json({ record });
});

// ──────────────────────────────────────────────────────────
// PATCH /records/:id — admin only
// ──────────────────────────────────────────────────────────
router.patch("/:id", authorize("admin"), (req, res) => {
  const errors = validateRecord(req.body, false);
  if (errors) return res.status(400).json({ errors });

  const record = getDb()
    .prepare("SELECT id FROM records WHERE id = ? AND deleted = 0")
    .get(req.params.id);
  if (!record) return res.status(404).json({ error: "Record not found" });

  const allowed = ["amount", "type", "category", "date", "notes"];
  const fields = Object.keys(req.body).filter((k) => allowed.includes(k));
  if (!fields.length) return res.status(400).json({ error: "No valid fields provided" });

  const setParts = [...fields.map((f) => `${f} = ?`), "updated_at = datetime('now')"].join(", ");
  const values = fields.map((f) => {
    if (f === "category" || f === "notes") return req.body[f]?.trim() ?? null;
    return req.body[f];
  });

  getDb()
    .prepare(`UPDATE records SET ${setParts} WHERE id = ?`)
    .run(...values, req.params.id);

  const updated = getDb().prepare("SELECT * FROM records WHERE id = ?").get(req.params.id);
  res.json({ record: updated });
});

// ──────────────────────────────────────────────────────────
// DELETE /records/:id — soft delete, admin only
// ──────────────────────────────────────────────────────────
router.delete("/:id", authorize("admin"), (req, res) => {
  const result = getDb()
    .prepare("UPDATE records SET deleted = 1, updated_at = datetime('now') WHERE id = ? AND deleted = 0")
    .run(req.params.id);

  if (result.changes === 0) return res.status(404).json({ error: "Record not found" });
  res.status(204).send();
});

module.exports = router;
