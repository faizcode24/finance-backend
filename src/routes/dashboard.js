const express = require("express");
const { getDb } = require("../db/database");
const { authenticate, authorize } = require("../middleware/auth");

const router = express.Router();

// All dashboard routes require authentication (viewer, analyst, admin)
router.use(authenticate);

// ──────────────────────────────────────────────────────────
// GET /dashboard/summary
// Returns: total income, total expenses, net balance
// ──────────────────────────────────────────────────────────
router.get("/summary", (req, res) => {
  const row = getDb()
    .prepare(`
      SELECT
        COALESCE(SUM(CASE WHEN type = 'income'  THEN amount ELSE 0 END), 0) AS total_income,
        COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS total_expenses
      FROM records
      WHERE deleted = 0
    `)
    .get();

  res.json({
    total_income:   row.total_income,
    total_expenses: row.total_expenses,
    net_balance:    row.total_income - row.total_expenses,
  });
});

// ──────────────────────────────────────────────────────────
// GET /dashboard/categories
// Returns: per-category totals split by income/expense
// ──────────────────────────────────────────────────────────
router.get("/categories", (req, res) => {
  const rows = getDb()
    .prepare(`
      SELECT category, type,
             ROUND(SUM(amount), 2) AS total,
             COUNT(*) AS count
      FROM records
      WHERE deleted = 0
      GROUP BY category, type
      ORDER BY total DESC
    `)
    .all();

  res.json({ categories: rows });
});

// ──────────────────────────────────────────────────────────
// GET /dashboard/trends?period=monthly|weekly
// Returns: income/expense totals per period
// Analyst + Admin only
// ──────────────────────────────────────────────────────────
router.get("/trends", authorize("analyst", "admin"), (req, res) => {
  const period = req.query.period ?? "monthly";
  if (!["monthly", "weekly"].includes(period)) {
    return res.status(400).json({ error: "period must be 'monthly' or 'weekly'" });
  }

  // SQLite strftime: %Y-%m for monthly, %Y-%W for weekly
  const fmt = period === "monthly" ? "%Y-%m" : "%Y-%W";

  const rows = getDb()
    .prepare(`
      SELECT
        strftime('${fmt}', date) AS period,
        ROUND(SUM(CASE WHEN type = 'income'  THEN amount ELSE 0 END), 2) AS income,
        ROUND(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 2) AS expenses
      FROM records
      WHERE deleted = 0
      GROUP BY period
      ORDER BY period ASC
    `)
    .all();

  res.json({ period, trends: rows });
});

// ──────────────────────────────────────────────────────────
// GET /dashboard/recent?limit=5
// Returns: most recent N records
// ──────────────────────────────────────────────────────────
router.get("/recent", (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 5, 1), 50);

  const records = getDb()
    .prepare(`
      SELECT r.id, r.amount, r.type, r.category, r.date, r.notes,
             u.name AS created_by_name
      FROM records r
      LEFT JOIN users u ON r.created_by = u.id
      WHERE r.deleted = 0
      ORDER BY r.date DESC, r.id DESC
      LIMIT ?
    `)
    .all(limit);

  res.json({ records });
});

module.exports = router;
