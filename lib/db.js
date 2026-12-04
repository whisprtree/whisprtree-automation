// Tiny flat-file "database" for orders. Good enough for low order volume at launch.
// Swap for a real database later if volume grows — the rest of the app only
// talks to this module, so that swap stays contained to this file.
const fs = require("fs");
const path = require("path");

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "data");
const DB_FILE = path.join(DATA_DIR, "orders.json");

function ensureReady() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) fs.writeFileSync(DB_FILE, "{}");
}

function readAll() {
  ensureReady();
  const raw = fs.readFileSync(DB_FILE, "utf8");
  try {
    return JSON.parse(raw || "{}");
  } catch (e) {
    throw new Error("orders.json is corrupted: " + e.message);
  }
}

function writeAll(data) {
  ensureReady();
  const tmp = DB_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, DB_FILE);
}

function getOrder(token) {
  const all = readAll();
  return all[token] || null;
}

function saveOrder(token, record) {
  const all = readAll();
  all[token] = { ...all[token], ...record, updated_at: new Date().toISOString() };
  writeAll(all);
  return all[token];
}

function findByShopifyOrderId(shopifyOrderId) {
  const all = readAll();
  for (const token of Object.keys(all)) {
    if (all[token].shopify_order_id === shopifyOrderId) return { token, ...all[token] };
  }
  return null;
}

module.exports = { getOrder, saveOrder, findByShopifyOrderId, readAll };
