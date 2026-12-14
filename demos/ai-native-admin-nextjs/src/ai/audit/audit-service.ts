import { getDb } from '@/infrastructure/database/db';
import { ensureSeeded } from '@/infrastructure/database/seed';
import type { AuditLogRecord, ToolRiskLevel } from '@/types/ai';

export function logAudit(entry: {
  task_id?: string | null;
  actor_id: string;
  trigger_source: string;
  tool_name: string;
  arguments: Record<string, unknown>;
  policy_decision: string;
  risk_level: ToolRiskLevel;
  before_state?: unknown;
  after_state?: unknown;
  approved_by?: string | null;
  rollback_supported?: boolean;
  duration_ms?: number;
}): AuditLogRecord {
  ensureSeeded();
  const db = getDb();
  const id = `AUD-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const createdAt = new Date().toISOString();

  db.prepare(
    `
    INSERT INTO ai_audit_logs (
      id, task_id, actor_id, trigger_source, tool_name, arguments_json,
      policy_decision, risk_level, before_state_json, after_state_json,
      approved_by, rollback_supported, rolled_back, duration_ms, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
  `
  ).run(
    id,
    entry.task_id ?? null,
    entry.actor_id,
    entry.trigger_source,
    entry.tool_name,
    JSON.stringify(entry.arguments ?? {}),
    entry.policy_decision,
    entry.risk_level,
    entry.before_state !== undefined ? JSON.stringify(entry.before_state) : null,
    entry.after_state !== undefined ? JSON.stringify(entry.after_state) : null,
    entry.approved_by ?? null,
    entry.rollback_supported ? 1 : 0,
    entry.duration_ms ?? 0,
    createdAt
  );

  return {
    id,
    task_id: entry.task_id ?? null,
    actor_id: entry.actor_id,
    trigger_source: entry.trigger_source,
    tool_name: entry.tool_name,
    arguments: entry.arguments,
    policy_decision: entry.policy_decision,
    risk_level: entry.risk_level,
    before_state: entry.before_state ?? null,
    after_state: entry.after_state ?? null,
    approved_by: entry.approved_by ?? null,
    rollback_supported: Boolean(entry.rollback_supported),
    rolled_back: false,
    duration_ms: entry.duration_ms ?? 0,
    created_at: createdAt,
  };
}

export function listAuditLogs(filters?: { tool_name?: string; decision?: string; limit?: number }): AuditLogRecord[] {
  ensureSeeded();
  const db = getDb();
  let query = 'SELECT * FROM ai_audit_logs WHERE 1=1';
  const params: (string | number)[] = [];

  if (filters?.tool_name) {
    query += ' AND tool_name = ?';
    params.push(filters.tool_name);
  }
  if (filters?.decision) {
    query += ' AND policy_decision = ?';
    params.push(filters.decision);
  }
  query += ' ORDER BY created_at DESC LIMIT ?';
  params.push(filters?.limit ?? 100);

  const rows = db.prepare(query).all(...params) as Array<{
    id: string;
    task_id: string | null;
    actor_id: string;
    trigger_source: string;
    tool_name: string;
    arguments_json: string;
    policy_decision: string;
    risk_level: string;
    before_state_json: string | null;
    after_state_json: string | null;
    approved_by: string | null;
    rollback_supported: number;
    rolled_back: number;
    duration_ms: number;
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    task_id: r.task_id,
    actor_id: r.actor_id,
    trigger_source: r.trigger_source,
    tool_name: r.tool_name,
    arguments: JSON.parse(r.arguments_json || '{}'),
    policy_decision: r.policy_decision,
    risk_level: r.risk_level as ToolRiskLevel,
    before_state: r.before_state_json ? JSON.parse(r.before_state_json) : null,
    after_state: r.after_state_json ? JSON.parse(r.after_state_json) : null,
    approved_by: r.approved_by,
    rollback_supported: Boolean(r.rollback_supported),
    rolled_back: Boolean(r.rolled_back),
    duration_ms: r.duration_ms,
    created_at: r.created_at,
  }));
}

export function rollbackAuditLog(auditId: string, actorId: string): { restored: unknown; rollback_audit: AuditLogRecord } {
  ensureSeeded();
  const db = getDb();
  const row = db.prepare('SELECT * FROM ai_audit_logs WHERE id = ?').get(auditId) as
    | {
        id: string;
        task_id: string | null;
        tool_name: string;
        before_state_json: string | null;
        after_state_json: string | null;
        rollback_supported: number;
        rolled_back: number;
      }
    | undefined;

  if (!row) {
    throw new Error(`Không tìm thấy Audit Log ${auditId}`);
  }
  if (!row.rollback_supported) {
    throw new Error(`Hành động "${row.tool_name}" không hỗ trợ hoàn tác (rollback).`);
  }
  if (row.rolled_back) {
    throw new Error(`Audit Log ${auditId} đã được hoàn tác trước đó.`);
  }
  if (!row.before_state_json) {
    throw new Error('Không có snapshot dữ liệu trước thay đổi để hoàn tác.');
  }

  const beforeState = JSON.parse(row.before_state_json) as Record<string, unknown>;
  const now = new Date().toISOString();

  if (row.tool_name === 'products.update_stock') {
    db.prepare('UPDATE products SET stock = ?, updated_at = ? WHERE id = ?').run(
      Number(beforeState.stock),
      now,
      String(beforeState.id)
    );
  } else if (row.tool_name === 'products.bulk_create') {
    const afterState = row.after_state_json ? (JSON.parse(row.after_state_json) as Record<string, unknown>) : {};
    const createdIds = Array.isArray(afterState.created_ids) ? (afterState.created_ids as string[]) : [];
    for (const id of createdIds) {
      db.prepare('DELETE FROM products WHERE id = ?').run(id);
    }
    const updatedBefore = Array.isArray(beforeState.updated_before)
      ? (beforeState.updated_before as Array<Record<string, unknown>>)
      : [];
    for (const prev of updatedBefore) {
      db.prepare(
        `UPDATE products SET name = ?, category = ?, brand = ?, price_vnd = ?, cost_vnd = ?, stock = ?,
         min_stock = ?, warranty_months = ?, image_url = ?, description = ?, updated_at = ? WHERE id = ?`
      ).run(
        String(prev.name),
        String(prev.category),
        String(prev.brand),
        Number(prev.price_vnd),
        Number(prev.cost_vnd),
        Number(prev.stock),
        Number(prev.min_stock),
        Number(prev.warranty_months),
        prev.image_url ? String(prev.image_url) : null,
        prev.description ? String(prev.description) : null,
        now,
        String(prev.id)
      );
    }
  } else if (row.tool_name === 'orders.update_status' || row.tool_name === 'orders.cancel') {
    db.prepare('UPDATE orders SET status = ?, note = ?, updated_at = ? WHERE id = ?').run(
      String(beforeState.status),
      beforeState.note ? String(beforeState.note) : null,
      now,
      String(beforeState.id)
    );
    // If cancelling had restored stock, reverse that restoration on rollback
    if (row.tool_name === 'orders.cancel' && Array.isArray(beforeState.items)) {
      for (const it of beforeState.items as Array<{ product_id: string; quantity: number }>) {
        db.prepare('UPDATE products SET stock = MAX(0, stock - ?), updated_at = ? WHERE id = ?').run(
          it.quantity,
          now,
          it.product_id
        );
      }
    }
  } else {
    throw new Error(`Chưa cấu hình rollback handler cho tool ${row.tool_name}`);
  }

  db.prepare('UPDATE ai_audit_logs SET rolled_back = 1 WHERE id = ?').run(auditId);

  const rollbackAudit = logAudit({
    task_id: row.task_id,
    actor_id: actorId,
    trigger_source: 'manual_rollback',
    tool_name: `${row.tool_name}.rollback`,
    arguments: { rolled_back_audit_id: auditId },
    policy_decision: 'allowed',
    risk_level: 'medium',
    before_state: row.after_state_json ? JSON.parse(row.after_state_json) : null,
    after_state: beforeState,
    rollback_supported: false,
  });

  return { restored: beforeState, rollback_audit: rollbackAudit };
}
