/**
 * Lightweight validation helpers.
 * Each returns null (ok) or an array of error strings.
 */

function validateLogin({ email, password } = {}) {
  const errors = [];
  if (!email || typeof email !== "string") errors.push("email is required");
  if (!password || typeof password !== "string") errors.push("password is required");
  return errors.length ? errors : null;
}

function validateUser({ name, email, password, role, status } = {}, isCreate = true) {
  const errors = [];
  const ROLES = ["viewer", "analyst", "admin"];
  const STATUSES = ["active", "inactive"];

  if (isCreate) {
    if (!name?.trim()) errors.push("name is required");
    if (!email?.trim()) errors.push("email is required");
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push("email is invalid");
    if (!password || password.length < 6) errors.push("password must be at least 6 characters");
    if (!role || !ROLES.includes(role)) errors.push(`role must be one of: ${ROLES.join(", ")}`);
  } else {
    if (name !== undefined && !name.trim()) errors.push("name cannot be blank");
    if (email !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push("email is invalid");
    if (role !== undefined && !ROLES.includes(role)) errors.push(`role must be one of: ${ROLES.join(", ")}`);
    if (status !== undefined && !STATUSES.includes(status)) errors.push(`status must be one of: ${STATUSES.join(", ")}`);
  }

  return errors.length ? errors : null;
}

function validateRecord({ amount, type, category, date, notes } = {}, isCreate = true) {
  const errors = [];
  const TYPES = ["income", "expense"];

  if (isCreate) {
    if (amount === undefined) errors.push("amount is required");
    else if (typeof amount !== "number" || amount <= 0) errors.push("amount must be a positive number");
    if (!type) errors.push("type is required");
    else if (!TYPES.includes(type)) errors.push(`type must be one of: ${TYPES.join(", ")}`);
    if (!category?.trim()) errors.push("category is required");
    if (!date) errors.push("date is required");
    else if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) errors.push("date must be YYYY-MM-DD");
  } else {
    if (amount !== undefined && (typeof amount !== "number" || amount <= 0))
      errors.push("amount must be a positive number");
    if (type !== undefined && !TYPES.includes(type))
      errors.push(`type must be one of: ${TYPES.join(", ")}`);
    if (category !== undefined && !category.trim()) errors.push("category cannot be blank");
    if (date !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(date))
      errors.push("date must be YYYY-MM-DD");
  }

  if (notes !== undefined && typeof notes !== "string") errors.push("notes must be a string");

  return errors.length ? errors : null;
}

function validateRecordFilters({ type, category, date_from, date_to, page, limit } = {}) {
  const errors = [];
  if (type && !["income", "expense"].includes(type)) errors.push("type must be income or expense");
  if (date_from && !/^\d{4}-\d{2}-\d{2}$/.test(date_from)) errors.push("date_from must be YYYY-MM-DD");
  if (date_to && !/^\d{4}-\d{2}-\d{2}$/.test(date_to)) errors.push("date_to must be YYYY-MM-DD");
  if (page !== undefined && (!Number.isInteger(+page) || +page < 1)) errors.push("page must be a positive integer");
  if (limit !== undefined && (!Number.isInteger(+limit) || +limit < 1 || +limit > 100))
    errors.push("limit must be between 1 and 100");
  return errors.length ? errors : null;
}

module.exports = { validateLogin, validateUser, validateRecord, validateRecordFilters };
