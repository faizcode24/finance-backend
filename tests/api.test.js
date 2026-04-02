/**
 * Integration tests — uses Node's built-in test runner (node --test).
 * Spins up the app against an in-memory SQLite database.
 *
 * Run: npm test
 */

process.env.DB_PATH = ":memory:";
process.env.JWT_SECRET = "test-secret";
process.env.PORT = "0"; // random port

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");

// Bootstrap app + seed a test admin
let app, server, base;
let adminToken, viewerToken, analystToken;

before(async () => {
  app = require("../src/app");
  // app.listen() was already called; grab the address
  await new Promise((r) => setTimeout(r, 100)); // wait for listen
  server = app;

  const bcrypt = require("bcryptjs");
  const { getDb } = require("../src/db/database");
  const { signToken } = require("../src/middleware/auth");

  const db = getDb();
  db.prepare("INSERT INTO users (name,email,password,role) VALUES(?,?,?,?)").run(
    "Test Admin","admin@test.com", bcrypt.hashSync("admin123",10),"admin"
  );
  db.prepare("INSERT INTO users (name,email,password,role) VALUES(?,?,?,?)").run(
    "Test Viewer","viewer@test.com", bcrypt.hashSync("viewer123",10),"viewer"
  );
  db.prepare("INSERT INTO users (name,email,password,role) VALUES(?,?,?,?)").run(
    "Test Analyst","analyst@test.com", bcrypt.hashSync("analyst123",10),"analyst"
  );

  const admin   = db.prepare("SELECT * FROM users WHERE email = ?").get("admin@test.com");
  const viewer  = db.prepare("SELECT * FROM users WHERE email = ?").get("viewer@test.com");
  const analyst = db.prepare("SELECT * FROM users WHERE email = ?").get("analyst@test.com");

  adminToken   = signToken(admin);
  viewerToken  = signToken(viewer);
  analystToken = signToken(analyst);
});

// Helper: make JSON requests against the Express app directly
async function req(method, path, body, token) {
  const { default: http } = await import("node:http");
  const PORT = process.env.PORT || 3000;
  const addr = `http://localhost:3000${path}`;

  // Use fetch (Node 18+)
  const opts = {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  };
  const r = await fetch(addr, opts);
  const text = await r.text();
  let json;
  try { json = JSON.parse(text); } catch { json = text; }
  return { status: r.status, body: json };
}

// ── Auth ─────────────────────────────────────────────────

test("POST /auth/login — valid credentials returns token", async () => {
  const { status, body } = await req("POST", "/auth/login", {
    email: "admin@test.com", password: "admin123",
  });
  assert.equal(status, 200);
  assert.ok(body.token);
  assert.equal(body.user.role, "admin");
});

test("POST /auth/login — wrong password returns 401", async () => {
  const { status } = await req("POST", "/auth/login", {
    email: "admin@test.com", password: "wrong",
  });
  assert.equal(status, 401);
});

test("POST /auth/register — missing fields returns 400", async () => {
  const { status, body } = await req("POST", "/auth/register", { email: "x@x.com" });
  assert.equal(status, 400);
  assert.ok(Array.isArray(body.errors));
});

// ── Records ──────────────────────────────────────────────

test("POST /records — admin can create a record", async () => {
  const { status, body } = await req("POST", "/records", {
    amount: 1500, type: "income", category: "Salary", date: "2024-03-01",
  }, adminToken);
  assert.equal(status, 201);
  assert.equal(body.record.category, "Salary");
});

test("POST /records — viewer gets 403", async () => {
  const { status } = await req("POST", "/records", {
    amount: 100, type: "income", category: "Test", date: "2024-03-01",
  }, viewerToken);
  assert.equal(status, 403);
});

test("POST /records — invalid amount returns 400", async () => {
  const { status, body } = await req("POST", "/records", {
    amount: -50, type: "income", category: "Test", date: "2024-03-01",
  }, adminToken);
  assert.equal(status, 400);
  assert.ok(body.errors.some(e => e.includes("amount")));
});

test("GET /records — viewer can list records", async () => {
  const { status, body } = await req("GET", "/records", null, viewerToken);
  assert.equal(status, 200);
  assert.ok(Array.isArray(body.records));
  assert.ok(body.pagination);
});

test("GET /records — unauthenticated returns 401", async () => {
  const { status } = await req("GET", "/records");
  assert.equal(status, 401);
});

// ── Dashboard ────────────────────────────────────────────

test("GET /dashboard/summary — viewer can access", async () => {
  const { status, body } = await req("GET", "/dashboard/summary", null, viewerToken);
  assert.equal(status, 200);
  assert.ok("total_income" in body);
  assert.ok("net_balance" in body);
});

test("GET /dashboard/trends — viewer is denied", async () => {
  const { status } = await req("GET", "/dashboard/trends", null, viewerToken);
  assert.equal(status, 403);
});

test("GET /dashboard/trends — analyst can access", async () => {
  const { status, body } = await req("GET", "/dashboard/trends?period=monthly", null, analystToken);
  assert.equal(status, 200);
  assert.ok(Array.isArray(body.trends));
});

// ── Users ────────────────────────────────────────────────

test("GET /users — viewer gets 403", async () => {
  const { status } = await req("GET", "/users", null, viewerToken);
  assert.equal(status, 403);
});

test("GET /users — admin can list users", async () => {
  const { status, body } = await req("GET", "/users", null, adminToken);
  assert.equal(status, 200);
  assert.ok(Array.isArray(body.users));
});
