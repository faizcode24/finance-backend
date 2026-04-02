const bcrypt = require("bcryptjs");
const { getDb } = require("./database");

const db = getDb();

const hash = (pw) => bcrypt.hashSync(pw, 10);

// Seed users
const insertUser = db.prepare(`
  INSERT OR IGNORE INTO users (name, email, password, role) VALUES (?, ?, ?, ?)
`);

db.transaction(() => {
  insertUser.run("Alice Admin",   "alice@example.com",   hash("admin123"),   "admin");
  insertUser.run("Bob Analyst",   "bob@example.com",     hash("analyst123"), "analyst");
  insertUser.run("Carol Viewer",  "carol@example.com",   hash("viewer123"),  "viewer");
})();

const alice = db.prepare("SELECT id FROM users WHERE email = ?").get("alice@example.com");

const categories = ["Salary", "Freelance", "Rent", "Groceries", "Utilities", "Marketing", "Travel", "Software"];

const insertRecord = db.prepare(`
  INSERT INTO records (amount, type, category, date, notes, created_by)
  VALUES (?, ?, ?, ?, ?, ?)
`);

const now = new Date();

db.transaction(() => {
  for (let i = 0; i < 40; i++) {
    const d = new Date(now);
    d.setDate(now.getDate() - i * 3);
    const dateStr = d.toISOString().slice(0, 10);
    const isIncome = i % 3 === 0;
    const category = categories[i % categories.length];
    insertRecord.run(
      parseFloat((Math.random() * 4500 + 100).toFixed(2)),
      isIncome ? "income" : "expense",
      category,
      dateStr,
      `Auto-generated record #${i + 1}`,
      alice.id
    );
  }
})();

console.log("Seed complete. Demo accounts:");
console.log("  alice@example.com  / admin123   (admin)");
console.log("  bob@example.com    / analyst123 (analyst)");
console.log("  carol@example.com  / viewer123  (viewer)");
