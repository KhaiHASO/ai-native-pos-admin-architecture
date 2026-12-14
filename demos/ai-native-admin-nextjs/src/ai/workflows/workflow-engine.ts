import { getDb } from '@/infrastructure/database/db';
import { ensureSeeded } from '@/infrastructure/database/seed';
import type { WorkflowDefinition, WorkflowNode } from '@/types/ai';
import { callDeepSeek } from '../gateway/deepseek';
import { resolveUserById } from '../settings/settings-service';
import { invokeToolThroughGateway } from '../tools/gateway';

export interface WorkflowRunRecord {
  id: string;
  workflow_id: string;
  status: string;
  trigger_data: unknown;
  logs: Array<{
    node_id: string;
    label: string;
    type: string;
    status: string;
    output?: unknown;
  }>;
  started_at: string;
  finished_at: string | null;
}

export function listWorkflows(): WorkflowDefinition[] {
  ensureSeeded();
  const db = getDb();
  const rows = db.prepare('SELECT * FROM ai_workflows ORDER BY created_at DESC').all() as Array<{
    id: string;
    name: string;
    description: string;
    trigger_type: string;
    trigger_config_json: string;
    nodes_json: string;
    enabled: number;
    created_by: string;
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    trigger_type: r.trigger_type as 'schedule' | 'event' | 'manual',
    trigger_config: JSON.parse(r.trigger_config_json || '{}'),
    nodes: JSON.parse(r.nodes_json || '[]') as WorkflowNode[],
    enabled: Boolean(r.enabled),
    created_by: r.created_by,
    created_at: r.created_at,
  }));
}

export function listWorkflowRuns(workflowId?: string): WorkflowRunRecord[] {
  ensureSeeded();
  const db = getDb();
  const rows = (
    workflowId
      ? db.prepare('SELECT * FROM ai_workflow_runs WHERE workflow_id = ? ORDER BY started_at DESC LIMIT 20').all(workflowId)
      : db.prepare('SELECT * FROM ai_workflow_runs ORDER BY started_at DESC LIMIT 25').all()
  ) as Array<{
    id: string;
    workflow_id: string;
    status: string;
    trigger_data_json: string | null;
    logs_json: string;
    started_at: string;
    finished_at: string | null;
  }>;

  return rows.map((r) => ({
    id: r.id,
    workflow_id: r.workflow_id,
    status: r.status,
    trigger_data: r.trigger_data_json ? JSON.parse(r.trigger_data_json) : null,
    logs: JSON.parse(r.logs_json || '[]'),
    started_at: r.started_at,
    finished_at: r.finished_at,
  }));
}

export async function generateWorkflowFromNL(description: string, createdBy: string): Promise<WorkflowDefinition> {
  ensureSeeded();
  const llm = await callDeepSeek({
    responseFormat: 'json_object',
    temperature: 0.15,
    messages: [
      {
        role: 'system',
        content: `Bạn là AI Workflow Builder cho hệ thống POSMart Admin.
Chuyển mô tả tự nhiên thành 1 Workflow có cấu trúc gồm các node nối tiếp/rẽ nhánh.
Các tool có sẵn cho node tool_call:
- orders.find_overdue (args: { overdue_hours: number })
- products.find_low_stock (args: {})
- reports.revenue_summary (args: { days: number })
- customers.get_vip_analysis (args: {})
- knowledge.search (args: { query: string })

Trả về JSON đúng chuẩn:
{
  "name": "Tên quy trình ngắn gọn",
  "trigger_type": "schedule" | "event" | "manual",
  "trigger_config": { "cron": "0 8 * * *", "label": "..." },
  "nodes": [
    { "id": "n1", "type": "trigger", "label": "Trigger: ...", "config": {}, "next": "n2" },
    { "id": "n2", "type": "tool_call", "label": "...", "config": { "tool": "orders.find_overdue", "args": { "overdue_hours": 48 } }, "next": "n3" },
    { "id": "n3", "type": "rule_condition", "label": "Có kết quả > 0?", "config": { "field": "count", "operator": ">", "value": 0 }, "next_true": "n4", "next_false": "n6" },
    { "id": "n4", "type": "ai_analyze", "label": "AI phân tích dữ liệu", "config": { "prompt": "..." }, "next": "n5" },
    { "id": "n5", "type": "notify", "label": "Gửi thông báo nội bộ", "config": { "channel": "ops-team", "title": "..." }, "next": "n6" },
    { "id": "n6", "type": "end", "label": "Kết thúc & Ghi log", "config": {} }
  ]
}`,
      },
      { role: 'user', content: description },
    ],
  });

  let parsed: {
    name?: string;
    trigger_type?: 'schedule' | 'event' | 'manual';
    trigger_config?: Record<string, unknown>;
    nodes?: WorkflowNode[];
  };

  if (llm.mode === 'mock') {
    parsed = {
      name: description.slice(0, 60),
      trigger_type: 'schedule',
      trigger_config: { cron: '0 8 * * *', label: '08:00 mỗi ngày' },
      nodes: [
        { id: 'n1', type: 'trigger', label: 'Trigger: Theo lịch', config: {}, next: 'n2' },
        {
          id: 'n2',
          type: 'tool_call',
          label: 'Truy vấn đơn hàng quá hạn > 48h',
          config: { tool: 'orders.find_overdue', args: { overdue_hours: 48 } },
          next: 'n3',
        },
        {
          id: 'n3',
          type: 'rule_condition',
          label: 'Số lượng > 0?',
          config: { field: 'count', operator: '>', value: 0 },
          next_true: 'n4',
          next_false: 'n5',
        },
        {
          id: 'n4',
          type: 'notify',
          label: 'Gửi cảnh báo vận hành',
          config: { channel: 'ops-team', title: 'Cảnh báo quy trình tự động' },
          next: 'n5',
        },
        { id: 'n5', type: 'end', label: 'Kết thúc', config: {} },
      ],
    };
  } else {
    parsed = JSON.parse(llm.content);
  }

  const db = getDb();
  const id = `WF-${Date.now().toString().slice(-5)}`;
  const createdAt = new Date().toISOString();
  const name = parsed.name || 'Quy trình tự động POS';
  const triggerType = parsed.trigger_type || 'manual';
  const triggerConfig = parsed.trigger_config || {};
  const nodes = parsed.nodes || [];

  db.prepare(
    `INSERT INTO ai_workflows (id, name, description, trigger_type, trigger_config_json, nodes_json, enabled, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`
  ).run(id, name, description, triggerType, JSON.stringify(triggerConfig), JSON.stringify(nodes), createdBy, createdAt);

  return {
    id,
    name,
    description,
    trigger_type: triggerType,
    trigger_config: triggerConfig,
    nodes,
    enabled: true,
    created_by: createdBy,
    created_at: createdAt,
  };
}

export async function runWorkflow(
  workflowId: string,
  triggerData: Record<string, unknown> = {},
  actorId = 'admin_01'
): Promise<WorkflowRunRecord> {
  ensureSeeded();
  const wf = listWorkflows().find((w) => w.id === workflowId);
  if (!wf) {
    throw new Error(`Không tìm thấy workflow ${workflowId}`);
  }

  const db = getDb();
  const runId = `WFR-${Date.now().toString().slice(-6)}`;
  const startedAt = new Date().toISOString();
  const actor = resolveUserById(actorId);
  const logs: WorkflowRunRecord['logs'] = [];

  const nodeMap = new Map(wf.nodes.map((n) => [n.id, n]));
  let current: WorkflowNode | undefined = wf.nodes[0];
  let lastData: Record<string, unknown> = { ...triggerData };
  let guard = 0;

  while (current && guard < 15) {
    guard++;

    if (current.type === 'trigger') {
      logs.push({ node_id: current.id, label: current.label, type: current.type, status: 'done', output: triggerData });
      current = current.next ? nodeMap.get(current.next) : undefined;
      continue;
    }

    if (current.type === 'tool_call') {
      const toolName = String(current.config.tool || '');
      const args = (current.config.args as Record<string, unknown>) || {};
      const res = await invokeToolThroughGateway({
        taskId: null,
        actor,
        triggerSource: `workflow:${wf.id}`,
        toolName,
        rawArgs: args,
      });
      if (res.data && typeof res.data === 'object') {
        lastData = { ...lastData, ...(res.data as Record<string, unknown>) };
      }
      logs.push({
        node_id: current.id,
        label: current.label,
        type: current.type,
        status: res.trace.status,
        output: res.data ?? res.trace.error,
      });
      current = current.next ? nodeMap.get(current.next) : undefined;
      continue;
    }

    if (current.type === 'rule_condition') {
      // Deterministic rule evaluation without LLM cost
      const field = String(current.config.field || 'count');
      const val = Number(lastData[field] ?? 0);
      const target = Number(current.config.value ?? 0);
      const op = String(current.config.operator || '>');
      const matched = op === '>' ? val > target : op === '>=' ? val >= target : op === '==' ? val === target : val > 0;

      logs.push({
        node_id: current.id,
        label: current.label,
        type: current.type,
        status: 'done',
        output: { field, actual: val, operator: op, target, branch: matched ? 'TRUE' : 'FALSE' },
      });
      const nextId = matched ? current.next_true : current.next_false;
      current = nextId ? nodeMap.get(nextId) : undefined;
      continue;
    }

    if (current.type === 'ai_analyze') {
      const prompt = String(current.config.prompt || 'Phân tích ngắn gọn dữ liệu sau.');
      const llm = await callDeepSeek({
        temperature: 0.2,
        maxTokens: 600,
        messages: [
          { role: 'system', content: 'Bạn là AI Analyzer trong Workflow POSMart. Trả lời Tiếng Việt ngắn gọn, tập trung hành động.' },
          { role: 'user', content: `${prompt}\n\nDữ liệu:\n${JSON.stringify(lastData).slice(0, 4000)}` },
        ],
      });
      lastData.ai_summary = llm.content;
      logs.push({
        node_id: current.id,
        label: current.label,
        type: current.type,
        status: 'done',
        output: llm.content,
      });
      current = current.next ? nodeMap.get(current.next) : undefined;
      continue;
    }

    if (current.type === 'notify') {
      const channel = String(current.config.channel || 'ops-team');
      const title = String(current.config.title || wf.name);
      const message = String(lastData.ai_summary || `Workflow "${wf.name}" phát hiện dữ liệu cần xử lý.`);
      const res = await invokeToolThroughGateway({
        taskId: null,
        actor,
        triggerSource: `workflow:${wf.id}`,
        toolName: 'notifications.send_internal',
        rawArgs: { channel, title, message },
      });
      logs.push({
        node_id: current.id,
        label: current.label,
        type: current.type,
        status: res.trace.status,
        output: res.data,
      });
      current = current.next ? nodeMap.get(current.next) : undefined;
      continue;
    }

    if (current.type === 'end') {
      logs.push({ node_id: current.id, label: current.label, type: current.type, status: 'done' });
      break;
    }

    break;
  }

  const finishedAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO ai_workflow_runs (id, workflow_id, status, trigger_data_json, logs_json, started_at, finished_at)
     VALUES (?, ?, 'COMPLETED', ?, ?, ?, ?)`
  ).run(runId, wf.id, JSON.stringify(triggerData), JSON.stringify(logs), startedAt, finishedAt);

  return {
    id: runId,
    workflow_id: wf.id,
    status: 'COMPLETED',
    trigger_data: triggerData,
    logs,
    started_at: startedAt,
    finished_at: finishedAt,
  };
}
