import { getDb } from '@/infrastructure/database/db';
import { ensureSeeded } from '@/infrastructure/database/seed';
import {
  emitSystemEvent,
  getEventBus,
  isMonitorRegistered,
  markMonitorRegistered,
  type SystemEventRecord,
} from '@/infrastructure/events/event-bus';
import { callDeepSeek } from '../gateway/deepseek';
import { getAppSettings } from '../settings/settings-service';
import { listWorkflows, runWorkflow } from '../workflows/workflow-engine';
import { logAudit } from '../audit/audit-service';

export interface AIAlertRecord {
  id: string;
  event_id: string | null;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  analysis: string;
  recommended_action: string | null;
  status: 'open' | 'resolved';
  created_at: string;
}

export function listAIAlerts(limit = 25): AIAlertRecord[] {
  ensureSeeded();
  const db = getDb();
  return db
    .prepare('SELECT * FROM ai_alerts ORDER BY created_at DESC LIMIT ?')
    .all(limit) as unknown as AIAlertRecord[];
}

export function resolveAIAlert(alertId: string): void {
  ensureSeeded();
  const db = getDb();
  db.prepare("UPDATE ai_alerts SET status = 'resolved' WHERE id = ?").run(alertId);
}

export function ensureProactiveMonitorRegistered(): void {
  if (isMonitorRegistered()) return;
  markMonitorRegistered();

  getEventBus().on('system_event', (evt: SystemEventRecord) => {
    const settings = getAppSettings();
    if (!settings.proactive_auto_run || settings.kill_switch) return;
    // Process asynchronously so event emitter doesn't block synchronous DB writes
    void handleProactiveEvent(evt);
  });
}

export async function handleProactiveEvent(evt: SystemEventRecord): Promise<AIAlertRecord | null> {
  const db = getDb();

  // Rule-first filter: only escalate meaningful anomaly/operational events
  const monitoredTypes = [
    'inventory.low_stock',
    'order.overdue',
    'revenue.drop',
    'login.suspicious',
    'api.error_spike',
  ];
  if (!monitoredTypes.includes(evt.event_type)) {
    db.prepare('UPDATE system_events SET processed = 1 WHERE id = ?').run(evt.id);
    return null;
  }

  // Trigger matching event workflows first (deterministic rule layer)
  const workflows = listWorkflows().filter(
    (wf) => wf.enabled && wf.trigger_type === 'event' && wf.trigger_config.event_type === evt.event_type
  );
  for (const wf of workflows) {
    await runWorkflow(wf.id, evt.payload, 'admin_01');
  }

  // Use Monitoring Agent (DeepSeek) to analyze root cause & propose action
  const llm = await callDeepSeek({
    responseFormat: 'json_object',
    temperature: 0.2,
    maxTokens: 500,
    messages: [
      {
        role: 'system',
        content: `Bạn là Monitoring Agent chủ động (Proactive AI) của POSMart Admin.
Khi nhận một System Event bất thường, hãy phân tích nguyên nhân gốc và đề xuất hành động xử lý cụ thể bằng Tiếng Việt.
Trả về JSON:
{
  "severity": "info" | "warning" | "critical",
  "title": "Tiêu đề cảnh báo ngắn gọn",
  "analysis": "Phân tích nguyên nhân & tác động (2-3 câu)",
  "recommended_action": "Hành động đề xuất cụ thể"
}`,
      },
      {
        role: 'user',
        content: `Event Type: ${evt.event_type}\nSource: ${evt.source}\nPayload: ${JSON.stringify(evt.payload)}`,
      },
    ],
  });

  let parsed: {
    severity?: 'info' | 'warning' | 'critical';
    title?: string;
    analysis?: string;
    recommended_action?: string;
  } = {};

  if (llm.mode === 'mock') {
    parsed = {
      severity: 'warning',
      title: `Cảnh báo tự động: ${evt.event_type}`,
      analysis: `Phát hiện sự kiện ${evt.event_type} từ ${evt.source} với dữ liệu ${JSON.stringify(evt.payload)}.`,
      recommended_action: 'Kiểm tra chi tiết trong AI Monitoring Center và xử lý ngay.',
    };
  } else {
    try {
      parsed = JSON.parse(llm.content);
    } catch {
      parsed = {
        severity: 'warning',
        title: `Phát hiện bất thường: ${evt.event_type}`,
        analysis: llm.content.slice(0, 300),
        recommended_action: 'Xem chi tiết sự kiện và kiểm tra quy trình liên quan.',
      };
    }
  }

  const alertId = `ALT-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 4).toUpperCase()}`;
  const createdAt = new Date().toISOString();

  db.prepare(
    `INSERT INTO ai_alerts (id, event_id, severity, title, analysis, recommended_action, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'open', ?)`
  ).run(
    alertId,
    evt.id,
    parsed.severity || 'warning',
    parsed.title || `Cảnh báo ${evt.event_type}`,
    parsed.analysis || 'Đã phát hiện bất thường hệ thống.',
    parsed.recommended_action || 'Kiểm tra và xử lý.',
    createdAt
  );

  db.prepare('UPDATE system_events SET processed = 1 WHERE id = ?').run(evt.id);

  logAudit({
    actor_id: 'monitoring_agent',
    trigger_source: `event:${evt.event_type}`,
    tool_name: 'monitoring.proactive_analyze',
    arguments: { event_id: evt.id, payload: evt.payload },
    policy_decision: 'allowed',
    risk_level: 'read',
    after_state: { alert_id: alertId, severity: parsed.severity },
    rollback_supported: false,
    duration_ms: llm.duration_ms,
  });

  return {
    id: alertId,
    event_id: evt.id,
    severity: parsed.severity || 'warning',
    title: parsed.title || `Cảnh báo ${evt.event_type}`,
    analysis: parsed.analysis || '',
    recommended_action: parsed.recommended_action || null,
    status: 'open',
    created_at: createdAt,
  };
}

export async function triggerSimulatedEvent(
  eventType: string,
  payload: Record<string, unknown>
): Promise<{ event: SystemEventRecord; alert: AIAlertRecord | null }> {
  ensureSeeded();
  // Emit and persist event, then run proactive analysis synchronously so UI/API gets immediate feedback
  const db = getDb();
  const id = `EVT-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const createdAt = new Date().toISOString();

  db.prepare(
    `INSERT INTO system_events (id, event_type, source, payload_json, processed, created_at)
     VALUES (?, ?, ?, ?, 0, ?)`
  ).run(id, eventType, 'event-simulator', JSON.stringify(payload), createdAt);

  const event: SystemEventRecord = {
    id,
    event_type: eventType,
    source: 'event-simulator',
    payload,
    processed: false,
    created_at: createdAt,
  };

  const alert = await handleProactiveEvent(event);
  return { event, alert };
}

export { emitSystemEvent };
