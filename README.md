# Finance Backend

A role-based finance dashboard API built with **Node.js + Express + SQLite**.

## Quick start

```bash
npm install
npm run seed      # creates finance.db with demo users + 40 sample records
npm start         # starts on http://localhost:3000
```

Demo accounts created by seed:

| Email | Password | Role |
|---|---|---|
| alice@example.com | admin123 | admin |
| bob@example.com | analyst123 | analyst |
| carol@example.com | viewer123 | viewer |

---

## Project structure

```
src/
  app.js              ← Express entry point, middleware registration
  routes/
    auth.js           ← Login, register, /me
    users.js          ← User CRUD (admin only)
    records.js        ← Financial records CRUD + filters
    dashboard.js      ← Summary analytics endpoints
  middleware/
    auth.js           ← JWT verification + role-based authorize() factory
  db/
    database.js       ← SQLite connection + schema init
    seed.js           ← Demo data
  validators/
    index.js          ← Input validation helpers
tests/
  api.test.js         ← Integration tests (Node built-in runner)
```

---

## Roles & permissions

| Action | viewer | analyst | admin |
|---|:---:|:---:|:---:|
| Login / register | ✓ | ✓ | ✓ |
| GET /records (list, filters) | ✓ | ✓ | ✓ |
| GET /dashboard/summary | ✓ | ✓ | ✓ |
| GET /dashboard/recent | ✓ | ✓ | ✓ |
| GET /dashboard/categories | ✓ | ✓ | ✓ |
| GET /dashboard/trends | ✗ | ✓ | ✓ |
| POST/PATCH/DELETE /records | ✗ | ✗ | ✓ |
| GET/POST/PATCH/DELETE /users | ✗ | ✗ | ✓ |

---

## API Reference

### Auth

```
POST /auth/login          { email, password }  → { token, user }
POST /auth/register       { name, email, password }  → { token, user }  (role: viewer)
GET  /auth/me             (Bearer token) → { user }
```

### Users  *(admin only)*

```
GET    /users             → { users: [...] }
GET    /users/:id         → { user }
POST   /users             { name, email, password, role } → { user }
PATCH  /users/:id         { name?, email?, role?, status? } → { user }
DELETE /users/:id         → 204
```

### Financial records  *(read: all; write: admin)*

```
GET    /records           → { records, pagination }
  Query params: type, category, date_from, date_to, search, page, limit

GET    /records/:id       → { record }
POST   /records           { amount, type, category, date, notes? } → { record }
PATCH  /records/:id       { amount?, type?, category?, date?, notes? } → { record }
DELETE /records/:id       → 204  (soft delete)
```

Record fields:
- `amount`   — positive number
- `type`     — `"income"` | `"expense"`
- `category` — free text string
- `date`     — ISO date string `YYYY-MM-DD`
- `notes`    — optional string

### Dashboard  *(all authenticated users, trends: analyst+admin)*

```
GET /dashboard/summary     → { total_income, total_expenses, net_balance }
GET /dashboard/categories  → { categories: [{ category, type, total, count }] }
GET /dashboard/trends      → { period, trends: [{ period, income, expenses }] }
  Query: period=monthly|weekly  (default: monthly)
GET /dashboard/recent      → { records }
  Query: limit=5  (max 50)
```

---

## Error responses

All errors follow a consistent shape:

```json
{ "error": "Human-readable message" }
// or for validation:
{ "errors": ["field X is required", "amount must be positive"] }
```

| Code | Meaning |
|---|---|
| 400 | Validation error or bad input |
| 401 | Missing or invalid token |
| 403 | Authenticated but insufficient role |
| 404 | Resource not found |
| 409 | Conflict (e.g. duplicate email) |
| 500 | Unexpected server error |

---

## Running tests

```bash
npm test
```

Uses Node's built-in `node:test` runner — no extra dependencies required.

---

## Environment variables

| Variable | Default | Description |
|---|---|---|
| `PORT` | 3000 | HTTP port |
| `JWT_SECRET` | `dev-secret-change-in-production` | JWT signing key — **change in production** |
| `DB_PATH` | `./finance.db` | SQLite file path (`:memory:` for tests) |

---

## Design decisions & assumptions

**Authentication**: JWT (8h expiry). Tokens are stateless — revocation requires the admin to set `status = inactive`, which is checked on every request.

**Roles**: Three-tier model (viewer → analyst → admin). Self-registration always creates a viewer; admins assign elevated roles. An admin cannot demote themselves to prevent lockout.

**Soft deletes**: Records are never physically removed — `deleted = 1` hides them from all queries. This preserves audit history.

**Pagination**: Default page size is 20, max 100. Filters (type, category, date range, free-text search) compose cleanly via SQL `WHERE` building.

**Trends endpoint**: Restricted to analyst/admin because it reveals sensitive aggregate patterns. Summary stats (total income/expense) are available to all authenticated users.

**SQLite**: Chosen for zero-config local development. The `better-sqlite3` driver is synchronous, which fits Express's synchronous route handler style cleanly. Swapping for PostgreSQL would require minimal changes — only the `getDb()` helper and query syntax for date functions.

**Validation**: Done in pure JS before any DB call. Errors are collected and returned as an array so clients can highlight multiple fields at once.

**No rate limiting**: Out of scope for this assessment, but `express-rate-limit` would be a one-liner addition before deploying.
