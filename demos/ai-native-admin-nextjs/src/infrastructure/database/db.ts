import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

// Use createRequire to load Node 26 built-in node:sqlite cleanly in Next.js server runtime
const require = createRequire(import.meta.url);
const { DatabaseSync } = require('node:sqlite') as typeof import('node:sqlite');

export type SQLiteDB = InstanceType<typeof DatabaseSync>;

const globalForDb = globalThis as unknown as {
  __posDb?: SQLiteDB;
  __posDbSeeded?: boolean;
};

const DATA_DIR = path.join(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'pos_demo.db');

function initializeSchema(db: SQLiteDB): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      role TEXT NOT NULL,
      tenant_id TEXT NOT NULL,
      permissions_json TEXT NOT NULL,
      description TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      sku TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      brand TEXT NOT NULL,
      price_vnd INTEGER NOT NULL,
      cost_vnd INTEGER NOT NULL,
      stock INTEGER NOT NULL,
      min_stock INTEGER NOT NULL,
      sold_30d INTEGER NOT NULL DEFAULT 0,
      warranty_months INTEGER NOT NULL DEFAULT 12,
      image_url TEXT,
      description TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      business_type TEXT NOT NULL,
      tier TEXT NOT NULL,
      phone TEXT NOT NULL,
      city TEXT NOT NULL,
      total_spent_vnd INTEGER NOT NULL DEFAULT 0,
      orders_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      order_code TEXT NOT NULL UNIQUE,
      customer_id TEXT NOT NULL,
      status TEXT NOT NULL,
      total_vnd INTEGER NOT NULL,
      payment_method TEXT NOT NULL,
      payment_status TEXT NOT NULL,
      shipping_address TEXT NOT NULL,
      note TEXT,
      created_at TEXT NOT NULL,
      due_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (customer_id) REFERENCES customers(id)
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      unit_price_vnd INTEGER NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id)
    );

    CREATE TABLE IF NOT EXISTS knowledge_docs (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_tasks (
      id TEXT PRIMARY KEY,
      source TEXT NOT NULL,
      agent_name TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      prompt TEXT NOT NULL,
      status TEXT NOT NULL,
      plan_json TEXT NOT NULL DEFAULT '[]',
      outputs_json TEXT NOT NULL DEFAULT '[]',
      trace_json TEXT,
      error TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_approvals (
      id TEXT PRIMARY KEY,
      task_id TEXT,
      tool_name TEXT NOT NULL,
      arguments_json TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      risk_level TEXT NOT NULL,
      affected_records INTEGER NOT NULL DEFAULT 1,
      before_state_json TEXT,
      after_preview_json TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      decided_by TEXT,
      decided_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_audit_logs (
      id TEXT PRIMARY KEY,
      task_id TEXT,
      actor_id TEXT NOT NULL,
      trigger_source TEXT NOT NULL,
      tool_name TEXT NOT NULL,
      arguments_json TEXT NOT NULL,
      policy_decision TEXT NOT NULL,
      risk_level TEXT NOT NULL,
      before_state_json TEXT,
      after_state_json TEXT,
      approved_by TEXT,
      rollback_supported INTEGER NOT NULL DEFAULT 0,
      rolled_back INTEGER NOT NULL DEFAULT 0,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_workflows (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      trigger_type TEXT NOT NULL,
      trigger_config_json TEXT NOT NULL,
      nodes_json TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_workflow_runs (
      id TEXT PRIMARY KEY,
      workflow_id TEXT NOT NULL,
      status TEXT NOT NULL,
      trigger_data_json TEXT,
      logs_json TEXT NOT NULL,
      started_at TEXT NOT NULL,
      finished_at TEXT
    );

    CREATE TABLE IF NOT EXISTS ai_memories (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      key TEXT NOT NULL,
      content TEXT NOT NULL,
      category TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS system_events (
      id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL,
      source TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      processed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_alerts (
      id TEXT PRIMARY KEY,
      event_id TEXT,
      severity TEXT NOT NULL,
      title TEXT NOT NULL,
      analysis TEXT NOT NULL,
      recommended_action TEXT,
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  // Safe migration for existing SQLite databases created before image_url/description columns
  const cols = db.prepare('PRAGMA table_info(products)').all() as Array<{ name: string }>;
  const colNames = new Set(cols.map((c) => c.name));
  if (!colNames.has('image_url')) {
    db.exec('ALTER TABLE products ADD COLUMN image_url TEXT');
  }
  if (!colNames.has('description')) {
    db.exec('ALTER TABLE products ADD COLUMN description TEXT');
  }
}

export function getDb(): SQLiteDB {
  if (!globalForDb.__posDb) {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const db = new DatabaseSync(DB_PATH);
    initializeSchema(db);
    globalForDb.__posDb = db;
  }
  return globalForDb.__posDb;
}
