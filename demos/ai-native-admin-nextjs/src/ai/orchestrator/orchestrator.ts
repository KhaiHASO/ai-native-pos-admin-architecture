import { getDb } from '@/infrastructure/database/db';
import { ensureSeeded } from '@/infrastructure/database/seed';
import { publishTaskEvent } from '@/infrastructure/queue/task-stream';
import type { AITaskRecord, InputSource, NormalizedAIRequest, StructuredOutputBlock, UIContextPayload } from '@/types/ai';
import { buildResolvedContext } from '../context/context-engine';
import { detectPromptInjection } from '../policies/policy-engine';
import { logAudit } from '../audit/audit-service';
import { readTask, runAgentLifecycle } from '../agents/agent-runner';

function selectSpecializedAgent(prompt: string, page: string): string {
  const lower = prompt.toLowerCase();
  if (lower.includes('workflow') || lower.includes('quy trình') || lower.includes('mỗi ngày') || lower.includes('định kỳ')) {
    return 'Workflow Agent';
  }
  if (lower.includes('bảo hành') || lower.includes('chính sách') || lower.includes('chiết khấu') || lower.includes('quy định')) {
    return 'Knowledge Agent';
  }
  if (lower.includes('sql') || lower.includes('doanh thu') || lower.includes('biểu đồ') || lower.includes('thống kê') || lower.includes('báo cáo')) {
    return 'Reporting & Data Agent';
  }
  if (lower.includes('tồn kho') || lower.includes('nhập hàng') || lower.includes('sunmi') || lower.includes('imin') || page.includes('/products')) {
    return 'Inventory Agent';
  }
  if (lower.includes('đơn hàng') || lower.includes('quá hạn') || lower.includes('hủy đơn') || page.includes('/orders')) {
    return 'Order Agent';
  }
  return 'Operations Orchestrator Agent';
}

export function normalizeInputRequest(input: {
  prompt: string;
  source?: InputSource;
  user_id?: string;
  tenant_id?: string;
  context?: Partial<UIContextPayload>;
  execution_mode?: 'auto' | 'plan_only';
  document_meta?: { filename: string; mime_type?: string; size?: number };
}): NormalizedAIRequest {
  return {
    request_id: `REQ-${Date.now().toString().slice(-6)}`,
    source: input.source || 'admin_ui',
    actor: {
      user_id: input.user_id || 'admin_01',
      tenant_id: input.tenant_id || 'org_posmart',
    },
    input: {
      type: input.document_meta ? 'document' : 'natural_language',
      content: input.prompt,
      document_meta: input.document_meta,
    },
    context: {
      current_page: input.context?.current_page || '/',
      selected_records: input.context?.selected_records || [],
      active_filters: input.context?.active_filters || {},
    },
    execution_mode: input.execution_mode || 'auto',
  };
}

export async function dispatchAITask(rawInput: {
  prompt: string;
  source?: InputSource;
  user_id?: string;
  context?: Partial<UIContextPayload>;
  execution_mode?: 'auto' | 'plan_only';
  document_meta?: { filename: string; mime_type?: string; size?: number };
}): Promise<AITaskRecord> {
  ensureSeeded();
  const request = normalizeInputRequest(rawInput);
  const context = buildResolvedContext(request);
  const selectedAgent = selectSpecializedAgent(request.input.content, context.page);

  const db = getDb();
  const taskId = `TASK-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO ai_tasks (id, source, agent_name, actor_id, prompt, status, plan_json, outputs_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'PENDING', '[]', '[]', ?, ?)`
  ).run(taskId, request.source, selectedAgent, context.actor.id, request.input.content, now, now);

  // Prompt Injection Guard
  const injection = detectPromptInjection(request.input.content);
  if (injection.flagged) {
    const blockedOutputs: StructuredOutputBlock[] = [
      {
        type: 'alert',
        severity: 'critical',
        title: 'AI Governance: Chặn Prompt Injection',
        message: injection.reason || 'Phát hiện nội dung cố tình vượt quyền kiểm soát.',
        recommended_action: 'Sự kiện đã được ghi vào Audit Log để đội bảo mật kiểm tra.',
      },
    ];
    const trace = {
      normalized_request: request,
      resolved_context: context,
      selected_agent: selectedAgent,
      injection_check: injection,
      plan: [],
      tool_calls: [],
      rag_citations: [],
      sql_queries: [],
      llm_calls: [],
      total_duration_ms: 5,
      structured_outputs: blockedOutputs,
    };

    db.prepare(
      `UPDATE ai_tasks SET status = 'FAILED', outputs_json = ?, trace_json = ?, error = ?, updated_at = ? WHERE id = ?`
    ).run(JSON.stringify(blockedOutputs), JSON.stringify(trace), injection.reason || 'Blocked', new Date().toISOString(), taskId);

    logAudit({
      task_id: taskId,
      actor_id: context.actor.id,
      trigger_source: request.source,
      tool_name: 'governance.prompt_injection_guard',
      arguments: { prompt: request.input.content.slice(0, 200) },
      policy_decision: 'blocked_prompt_injection',
      risk_level: 'forbidden',
      rollback_supported: false,
    });

    publishTaskEvent(taskId, 'task.failed', { reason: injection.reason });
    return readTask(taskId)!;
  }

  return runAgentLifecycle({
    taskId,
    request,
    context,
    selectedAgent,
  });
}

export function listAITasks(limit = 30): AITaskRecord[] {
  ensureSeeded();
  const db = getDb();
  const rows = db.prepare('SELECT * FROM ai_tasks ORDER BY created_at DESC LIMIT ?').all(limit) as Array<{
    id: string;
    source: string;
    agent_name: string;
    actor_id: string;
    prompt: string;
    status: string;
    plan_json: string;
    outputs_json: string;
    trace_json: string | null;
    error: string | null;
    created_at: string;
    updated_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    source: r.source as AITaskRecord['source'],
    agent_name: r.agent_name,
    actor_id: r.actor_id,
    prompt: r.prompt,
    status: r.status as AITaskRecord['status'],
    plan: JSON.parse(r.plan_json || '[]'),
    outputs: JSON.parse(r.outputs_json || '[]'),
    trace: r.trace_json ? JSON.parse(r.trace_json) : null,
    error: r.error,
    created_at: r.created_at,
    updated_at: r.updated_at,
  }));
}

export function cancelAITask(taskId: string): AITaskRecord | null {
  ensureSeeded();
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare("UPDATE ai_tasks SET status = 'CANCELLED', updated_at = ? WHERE id = ?").run(now, taskId);
  publishTaskEvent(taskId, 'task.cancelled', { cancelled_at: now });
  return readTask(taskId);
}
