export type RBACRole = 'super_admin' | 'ops_manager' | 'sales_staff' | 'viewer';

export type PolicyMode = 'safe' | 'balanced' | 'advanced';

export type TaskStatus =
  | 'PENDING'
  | 'PLANNING'
  | 'AWAITING_APPROVAL'
  | 'RUNNING'
  | 'VERIFYING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

export type InputSource =
  | 'admin_ui'
  | 'command_bar'
  | 'inline_ai'
  | 'event'
  | 'schedule'
  | 'document'
  | 'external';

export type ToolRiskLevel = 'read' | 'low' | 'medium' | 'high' | 'forbidden';

export interface DemoUser {
  id: string;
  name: string;
  email: string;
  role: RBACRole;
  tenant_id: string;
  permissions: string[];
  description: string;
}

export interface UIContextPayload {
  current_page: string;
  selected_records: Array<{
    entity: 'product' | 'order' | 'customer';
    id: string;
    label?: string;
  }>;
  active_filters: Record<string, string | number | boolean | null>;
}

export interface NormalizedAIRequest {
  request_id: string;
  source: InputSource;
  actor: {
    user_id: string;
    tenant_id: string;
  };
  input: {
    type: 'natural_language' | 'event' | 'schedule' | 'document';
    content: string;
    document_meta?: {
      filename: string;
      mime_type?: string;
      size?: number;
    };
  };
  context: UIContextPayload;
  execution_mode: 'auto' | 'plan_only';
}

export interface ResolvedContext {
  actor: DemoUser;
  policy_mode: PolicyMode;
  model: string;
  page: string;
  active_filters: Record<string, string | number | boolean | null>;
  hydrated_records: unknown[];
  relevant_memories: Array<{
    id: string;
    key: string;
    content: string;
    category: string;
  }>;
  operational_snapshot: {
    total_products: number;
    low_stock_count: number;
    total_orders: number;
    overdue_orders_count: number;
    pending_approvals_count: number;
  };
}

export interface PlanStep {
  id: string;
  title: string;
  tool_hint?: string;
  reasoning: string;
  risk: ToolRiskLevel;
  status?: 'pending' | 'done' | 'awaiting_approval' | 'skipped' | 'failed';
}

export interface WorkflowNode {
  id: string;
  type: 'trigger' | 'tool_call' | 'rule_condition' | 'ai_analyze' | 'notify' | 'approval' | 'end';
  label: string;
  config: Record<string, unknown>;
  next_true?: string;
  next_false?: string;
  next?: string;
}

export interface WorkflowDefinition {
  id: string;
  name: string;
  description: string;
  trigger_type: 'schedule' | 'event' | 'manual';
  trigger_config: Record<string, unknown>;
  nodes: WorkflowNode[];
  enabled: boolean;
  created_by: string;
  created_at: string;
}

export type StructuredOutputBlock =
  | {
      type: 'text';
      content: string;
    }
  | {
      type: 'kpi_grid';
      title?: string;
      items: Array<{
        label: string;
        value: string | number;
        delta?: string;
        tone?: 'neutral' | 'positive' | 'warning' | 'danger';
      }>;
    }
  | {
      type: 'table';
      title: string;
      columns: Array<{ key: string; label: string }>;
      rows: Array<Record<string, string | number | boolean | null>>;
    }
  | {
      type: 'chart';
      title: string;
      chart_type: 'bar' | 'line' | 'pie';
      x_key: string;
      y_key: string;
      series_label?: string;
      data: Array<Record<string, string | number>>;
    }
  | {
      type: 'plan';
      title?: string;
      steps: PlanStep[];
    }
  | {
      type: 'approval';
      approval_id: string;
      tool_name: string;
      risk_level: ToolRiskLevel;
      affected_records: number;
      reason: string;
      message: string;
      arguments: Record<string, unknown>;
      before_state?: unknown;
      after_preview?: unknown;
      status: 'pending' | 'approved' | 'rejected';
    }
  | {
      type: 'alert';
      severity: 'info' | 'warning' | 'critical';
      title: string;
      message: string;
      recommended_action?: string;
    }
  | {
      type: 'navigation';
      label: string;
      href: string;
      description?: string;
    }
  | {
      type: 'workflow';
      workflow_id?: string;
      name: string;
      description: string;
      nodes: WorkflowNode[];
    }
  | {
      type: 'report';
      title: string;
      summary: string;
      highlights: string[];
      generated_at: string;
    }
  | {
      type: 'action';
      label: string;
      action_type: 'copilot_prompt' | 'navigate' | 'download_json';
      payload: Record<string, unknown>;
    }
  | {
      type: 'form';
      title: string;
      submit_prompt_template: string;
      fields: Array<{
        name: string;
        label: string;
        field_type: 'text' | 'number' | 'select';
        default_value?: string | number;
        options?: string[];
      }>;
    }
  | {
      type: 'file';
      filename: string;
      mime_type: string;
      content: string;
      description?: string;
    };

export interface ToolCallTrace {
  call_id: string;
  tool_name: string;
  risk_level: ToolRiskLevel;
  arguments: Record<string, unknown>;
  policy_decision: 'allowed' | 'require_approval' | 'denied_rbac' | 'denied_policy' | 'kill_switch';
  policy_reason: string;
  status: 'executed' | 'awaiting_approval' | 'denied' | 'failed';
  duration_ms: number;
  audit_id?: string;
  approval_id?: string;
  sql_executed?: string;
  result_preview?: unknown;
  error?: string;
}

export interface RAGCitation {
  doc_id: string;
  title: string;
  category: string;
  score: number;
  bm25_score: number;
  semantic_score: number;
  excerpt: string;
}

export interface XRayTrace {
  normalized_request: NormalizedAIRequest;
  resolved_context: ResolvedContext;
  selected_agent: string;
  injection_check: {
    flagged: boolean;
    reason?: string;
  };
  plan: PlanStep[];
  tool_calls: ToolCallTrace[];
  rag_citations: RAGCitation[];
  sql_queries: string[];
  llm_calls: Array<{
    stage: string;
    model: string;
    duration_ms: number;
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
    mode: 'live_deepseek' | 'mock';
  }>;
  total_duration_ms: number;
  structured_outputs: StructuredOutputBlock[];
}

export interface AITaskRecord {
  id: string;
  source: InputSource;
  agent_name: string;
  actor_id: string;
  prompt: string;
  status: TaskStatus;
  plan: PlanStep[];
  outputs: StructuredOutputBlock[];
  trace: XRayTrace | null;
  error?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ApprovalRecord {
  id: string;
  task_id: string | null;
  tool_name: string;
  arguments: Record<string, unknown>;
  actor_id: string;
  reason: string;
  risk_level: ToolRiskLevel;
  affected_records: number;
  before_state: unknown;
  after_preview: unknown;
  status: 'pending' | 'approved' | 'rejected';
  decided_by: string | null;
  decided_at: string | null;
  created_at: string;
}

export interface AuditLogRecord {
  id: string;
  task_id: string | null;
  actor_id: string;
  trigger_source: string;
  tool_name: string;
  arguments: Record<string, unknown>;
  policy_decision: string;
  risk_level: ToolRiskLevel;
  before_state: unknown;
  after_state: unknown;
  approved_by: string | null;
  rollback_supported: boolean;
  rolled_back: boolean;
  duration_ms: number;
  created_at: string;
}

export interface AppSettings {
  policy_mode: PolicyMode;
  active_model: string;
  kill_switch: boolean;
  mock_mode: boolean;
  proactive_auto_run: boolean;
}
