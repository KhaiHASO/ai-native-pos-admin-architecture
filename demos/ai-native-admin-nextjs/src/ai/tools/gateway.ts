import type { ApprovalRecord, DemoUser, ToolCallTrace } from '@/types/ai';
import { getRegisteredTool } from './registry';
import { evaluateToolPolicy } from '../policies/policy-engine';
import { logAudit } from '../audit/audit-service';
import { createApproval } from '../approvals/approval-service';

export interface GatewayCallResult {
  trace: ToolCallTrace;
  data?: unknown;
  approval?: ApprovalRecord;
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Timeout sau ${ms}ms khi gọi ${label}`)), ms);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function invokeToolThroughGateway(options: {
  taskId: string | null;
  actor: DemoUser;
  triggerSource: string;
  toolName: string;
  rawArgs: Record<string, unknown>;
  bypassApproval?: boolean;
}): Promise<GatewayCallResult> {
  const callId = `CALL-${Date.now().toString().slice(-5)}-${Math.random().toString(36).slice(2, 5)}`;
  const start = Date.now();
  const tool = getRegisteredTool(options.toolName);

  if (!tool) {
    return {
      trace: {
        call_id: callId,
        tool_name: options.toolName,
        risk_level: 'read',
        arguments: options.rawArgs,
        policy_decision: 'denied_policy',
        policy_reason: `Tool "${options.toolName}" chưa được đăng ký trong Tool Registry.`,
        status: 'denied',
        duration_ms: Date.now() - start,
        error: 'Unknown tool',
      },
    };
  }

  // 1. Policy & RBAC Check
  const policy = evaluateToolPolicy({
    actor: options.actor,
    toolName: tool.name,
    requiredPermissions: tool.requiredPermissions,
    riskLevel: tool.riskLevel,
    alwaysRequireApproval: tool.alwaysRequireApproval,
    bypassApproval: options.bypassApproval,
  });

  if (policy.decision === 'kill_switch' || policy.decision === 'denied_rbac' || policy.decision === 'denied_policy') {
    const audit = logAudit({
      task_id: options.taskId,
      actor_id: options.actor.id,
      trigger_source: options.triggerSource,
      tool_name: tool.name,
      arguments: options.rawArgs,
      policy_decision: policy.decision,
      risk_level: tool.riskLevel,
      rollback_supported: false,
      duration_ms: Date.now() - start,
    });

    return {
      trace: {
        call_id: callId,
        tool_name: tool.name,
        risk_level: tool.riskLevel,
        arguments: options.rawArgs,
        policy_decision: policy.decision,
        policy_reason: policy.reason,
        status: 'denied',
        duration_ms: Date.now() - start,
        audit_id: audit.id,
        error: policy.reason,
      },
    };
  }

  // 2. Validate Schema with Zod
  let parsedArgs: Record<string, unknown>;
  try {
    parsedArgs = tool.zodSchema.parse(options.rawArgs) as Record<string, unknown>;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Tham số tool không hợp lệ';
    return {
      trace: {
        call_id: callId,
        tool_name: tool.name,
        risk_level: tool.riskLevel,
        arguments: options.rawArgs,
        policy_decision: policy.decision,
        policy_reason: policy.reason,
        status: 'failed',
        duration_ms: Date.now() - start,
        error: `Validation error: ${message}`,
      },
    };
  }

  // 3. Human-in-the-loop Approval gate
  if (policy.decision === 'require_approval') {
    const preview = tool.previewChange
      ? tool.previewChange(parsedArgs)
      : { affected_records: 1, before_state: null, after_preview: parsedArgs };

    const approval = createApproval({
      task_id: options.taskId,
      tool_name: tool.name,
      arguments: parsedArgs,
      actor_id: options.actor.id,
      reason: policy.reason,
      risk_level: tool.riskLevel,
      affected_records: preview.affected_records,
      before_state: preview.before_state,
      after_preview: preview.after_preview,
    });

    const audit = logAudit({
      task_id: options.taskId,
      actor_id: options.actor.id,
      trigger_source: options.triggerSource,
      tool_name: tool.name,
      arguments: parsedArgs,
      policy_decision: 'require_approval',
      risk_level: tool.riskLevel,
      before_state: preview.before_state,
      after_state: preview.after_preview,
      rollback_supported: false,
      duration_ms: Date.now() - start,
    });

    return {
      approval,
      trace: {
        call_id: callId,
        tool_name: tool.name,
        risk_level: tool.riskLevel,
        arguments: parsedArgs,
        policy_decision: 'require_approval',
        policy_reason: policy.reason,
        status: 'awaiting_approval',
        duration_ms: Date.now() - start,
        audit_id: audit.id,
        approval_id: approval.id,
        result_preview: preview.after_preview,
      },
    };
  }

  // 4. Execute with Timeout & Retry
  let lastError: unknown = null;
  const maxAttempts = tool.idempotent ? 1 + tool.maxRetries : 1;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const execResult = await withTimeout(tool.execute(parsedArgs, options.actor), tool.timeoutMs, tool.name);
      const durationMs = Date.now() - start;

      const audit = logAudit({
        task_id: options.taskId,
        actor_id: options.actor.id,
        trigger_source: options.triggerSource,
        tool_name: tool.name,
        arguments: parsedArgs,
        policy_decision: 'allowed',
        risk_level: tool.riskLevel,
        before_state: execResult.before_state,
        after_state: execResult.after_state,
        rollback_supported: tool.rollbackSupported,
        duration_ms: durationMs,
      });

      return {
        data: execResult.data,
        trace: {
          call_id: callId,
          tool_name: tool.name,
          risk_level: tool.riskLevel,
          arguments: parsedArgs,
          policy_decision: 'allowed',
          policy_reason: policy.reason,
          status: 'executed',
          duration_ms: durationMs,
          audit_id: audit.id,
          sql_executed: execResult.sql_executed,
          result_preview: execResult.data,
        },
      };
    } catch (err) {
      lastError = err;
    }
  }

  const errMessage = lastError instanceof Error ? lastError.message : 'Lỗi thực thi tool';
  return {
    trace: {
      call_id: callId,
      tool_name: tool.name,
      risk_level: tool.riskLevel,
      arguments: parsedArgs,
      policy_decision: 'allowed',
      policy_reason: policy.reason,
      status: 'failed',
      duration_ms: Date.now() - start,
      error: errMessage,
    },
  };
}
