const express = require("express");
const app = express();

// ── Parse JSON bodies ─────────────────────────────────────
app.use(express.json());

// ── Request logging (simple dev logger) ──────────────────
app.use((req, _res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  next();
});

// ── Routes ───────────────────────────────────────────────
app.use("/auth",      require("./routes/auth"));
app.use("/users",     require("./routes/users"));
app.use("/records",   require("./routes/records"));
app.use("/dashboard", require("./routes/dashboard"));

// ── 404 handler ───────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ error: "Route not found" });
});

// ── Global error handler ──────────────────────────────────
// Catches any unhandled errors thrown in route handlers
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Finance backend running on http://localhost:${PORT}`);
  console.log(`Run 'npm run seed' to populate demo data`);
});

module.exports = app; // export for testing
