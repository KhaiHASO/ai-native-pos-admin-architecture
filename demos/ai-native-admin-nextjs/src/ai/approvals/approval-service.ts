import { getDb } from '@/infrastructure/database/db';
import { ensureSeeded } from '@/infrastructure/database/seed';
import { publishTaskEvent } from '@/infrastructure/queue/task-stream';
import type { ApprovalRecord, StructuredOutputBlock, ToolRiskLevel } from '@/types/ai';
import { getRegisteredTool } from '../tools/registry';
import { logAudit } from '../audit/audit-service';
import { resolveUserById } from '../settings/settings-service';

export function createApproval(input: {
  task_id: string | null;
  tool_name: string;
  arguments: Record<string, unknown>;
  actor_id: string;
  reason: string;
  risk_level: ToolRiskLevel;
  affected_records: number;
  before_state: unknown;
  after_preview: unknown;
}): ApprovalRecord {
  ensureSeeded();
  const db = getDb();
  const id = `APR-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
  const createdAt = new Date().toISOString();

  db.prepare(
    `
    INSERT INTO ai_approvals (
      id, task_id, tool_name, arguments_json, actor_id, reason,
      risk_level, affected_records, before_state_json, after_preview_json,
      status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
  `
  ).run(
    id,
    input.task_id,
    input.tool_name,
    JSON.stringify(input.arguments),
    input.actor_id,
    input.reason,
    input.risk_level,
    input.affected_records,
    input.before_state !== undefined ? JSON.stringify(input.before_state) : null,
    input.after_preview !== undefined ? JSON.stringify(input.after_preview) : null,
    createdAt
  );

  return {
    id,
    task_id: input.task_id,
    tool_name: input.tool_name,
    arguments: input.arguments,
    actor_id: input.actor_id,
    reason: input.reason,
    risk_level: input.risk_level,
    affected_records: input.affected_records,
    before_state: input.before_state,
    after_preview: input.after_preview,
    status: 'pending',
    decided_by: null,
    decided_at: null,
    created_at: createdAt,
  };
}

export function listApprovals(status?: string): ApprovalRecord[] {
  ensureSeeded();
  const db = getDb();
  let query = 'SELECT * FROM ai_approvals';
  const params: string[] = [];
  if (status && status !== 'all') {
    query += ' WHERE status = ?';
    params.push(status);
  }
  query += " ORDER BY (status = 'pending') DESC, created_at DESC";

  const rows = db.prepare(query).all(...params) as Array<{
    id: string;
    task_id: string | null;
    tool_name: string;
    arguments_json: string;
    actor_id: string;
    reason: string;
    risk_level: string;
    affected_records: number;
    before_state_json: string | null;
    after_preview_json: string | null;
    status: string;
    decided_by: string | null;
    decided_at: string | null;
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    task_id: r.task_id,
    tool_name: r.tool_name,
    arguments: JSON.parse(r.arguments_json || '{}'),
    actor_id: r.actor_id,
    reason: r.reason,
    risk_level: r.risk_level as ToolRiskLevel,
    affected_records: r.affected_records,
    before_state: r.before_state_json ? JSON.parse(r.before_state_json) : null,
    after_preview: r.after_preview_json ? JSON.parse(r.after_preview_json) : null,
    status: r.status as 'pending' | 'approved' | 'rejected',
    decided_by: r.decided_by,
    decided_at: r.decided_at,
    created_at: r.created_at,
  }));
}

export async function decideApproval(
  approvalId: string,
  decision: 'approve' | 'reject',
  decidedBy: string,
  editedArgs?: Record<string, unknown>
): Promise<{ approval: ApprovalRecord; execution_result?: unknown }> {
  ensureSeeded();
  const db = getDb();
  const existing = listApprovals('all').find((a) => a.id === approvalId);
  if (!existing) {
    throw new Error(`Không tìm thấy yêu cầu phê duyệt ${approvalId}`);
  }
  if (existing.status !== 'pending') {
    throw new Error(`Yêu cầu ${approvalId} đã được xử lý (${existing.status}).`);
  }

  const now = new Date().toISOString();
  const finalStatus = decision === 'approve' ? 'approved' : 'rejected';
  const finalArgs = editedArgs ?? existing.arguments;

  db.prepare(
    'UPDATE ai_approvals SET status = ?, arguments_json = ?, decided_by = ?, decided_at = ? WHERE id = ?'
  ).run(finalStatus, JSON.stringify(finalArgs), decidedBy, now, approvalId);

  let executionResult: unknown = null;

  if (decision === 'approve') {
    const tool = getRegisteredTool(existing.tool_name);
    if (!tool) {
      throw new Error(`Không tìm thấy tool ${existing.tool_name}`);
    }
    const actor = resolveUserById(existing.actor_id);
    const validatedArgs = tool.zodSchema.parse(finalArgs) as Record<string, unknown>;
    const start = Date.now();
    const res = await tool.execute(validatedArgs, actor);
    const durationMs = Date.now() - start;

    executionResult = res.data;

    logAudit({
      task_id: existing.task_id,
      actor_id: existing.actor_id,
      trigger_source: 'approval_center',
      tool_name: tool.name,
      arguments: validatedArgs,
      policy_decision: 'approved_and_executed',
      risk_level: tool.riskLevel,
      before_state: res.before_state,
      after_state: res.after_state ?? res.data,
      approved_by: decidedBy,
      rollback_supported: tool.rollbackSupported,
      duration_ms: durationMs,
    });
  } else {
    logAudit({
      task_id: existing.task_id,
      actor_id: existing.actor_id,
      trigger_source: 'approval_center',
      tool_name: existing.tool_name,
      arguments: finalArgs,
      policy_decision: 'rejected_by_human',
      risk_level: existing.risk_level,
      approved_by: decidedBy,
      rollback_supported: false,
    });
  }

  // Update linked AI Task status & outputs
  if (existing.task_id) {
    const taskRow = db
      .prepare('SELECT outputs_json FROM ai_tasks WHERE id = ?')
      .get(existing.task_id) as { outputs_json: string } | undefined;

    if (taskRow) {
      const outputs = JSON.parse(taskRow.outputs_json || '[]') as StructuredOutputBlock[];
      const updatedOutputs = outputs.map((block) => {
        if (block.type === 'approval' && block.approval_id === approvalId) {
          return { ...block, status: finalStatus } as StructuredOutputBlock;
        }
        return block;
      });

      updatedOutputs.push({
        type: 'alert',
        severity: decision === 'approve' ? 'info' : 'warning',
        title: decision === 'approve' ? `Đã phê duyệt & thực thi: ${existing.tool_name}` : `Đã từ chối: ${existing.tool_name}`,
        message:
          decision === 'approve'
            ? `Quản trị viên (${decidedBy}) đã phê duyệt. Tool đã chạy thành công và ghi Audit Log.`
            : `Quản trị viên (${decidedBy}) đã từ chối thực thi hành động này.`,
      });

      const remainingPending = db
        .prepare("SELECT COUNT(*) as cnt FROM ai_approvals WHERE task_id = ? AND status = 'pending'")
        .get(existing.task_id) as { cnt: number };

      const nextTaskStatus = remainingPending.cnt > 0 ? 'AWAITING_APPROVAL' : decision === 'approve' ? 'COMPLETED' : 'CANCELLED';

      db.prepare('UPDATE ai_tasks SET status = ?, outputs_json = ?, updated_at = ? WHERE id = ?').run(
        nextTaskStatus,
        JSON.stringify(updatedOutputs),
        now,
        existing.task_id
      );

      publishTaskEvent(
        existing.task_id,
        decision === 'approve' ? 'task.completed' : 'task.cancelled',
        { approval_id: approvalId, decision, decided_by: decidedBy }
      );
    }
  }

  const updatedApproval = listApprovals('all').find((a) => a.id === approvalId)!;
  return { approval: updatedApproval, execution_result: executionResult };
}
