import { getDb } from '@/infrastructure/database/db';
import { publishTaskEvent } from '@/infrastructure/queue/task-stream';
import type {
  AITaskRecord,
  NormalizedAIRequest,
  PlanStep,
  RAGCitation,
  ResolvedContext,
  StructuredOutputBlock,
  TaskStatus,
  ToolCallTrace,
  XRayTrace,
} from '@/types/ai';
import { callDeepSeek, type ChatMessage } from '../gateway/deepseek';
import { generateExecutionPlan } from '../planner/planner';
import { fromLLMToolName, getOpenAIToolsForActor } from '../tools/registry';
import { invokeToolThroughGateway } from '../tools/gateway';
import { sanitizeOutputBlocks } from '../generative-ui/schema-registry';
import type { TextToSQLResult } from '../data-query/text-to-sql';

function updateTaskDb(
  taskId: string,
  patch: {
    status?: TaskStatus;
    plan?: PlanStep[];
    outputs?: StructuredOutputBlock[];
    trace?: XRayTrace;
    error?: string | null;
  }
) {
  const db = getDb();
  const sets: string[] = ['updated_at = ?'];
  const params: (string | null)[] = [new Date().toISOString()];

  if (patch.status !== undefined) {
    sets.push('status = ?');
    params.push(patch.status);
  }
  if (patch.plan !== undefined) {
    sets.push('plan_json = ?');
    params.push(JSON.stringify(patch.plan));
  }
  if (patch.outputs !== undefined) {
    sets.push('outputs_json = ?');
    params.push(JSON.stringify(patch.outputs));
  }
  if (patch.trace !== undefined) {
    sets.push('trace_json = ?');
    params.push(JSON.stringify(patch.trace));
  }
  if (patch.error !== undefined) {
    sets.push('error = ?');
    params.push(patch.error);
  }

  params.push(taskId);
  db.prepare(`UPDATE ai_tasks SET ${sets.join(', ')} WHERE id = ?`).run(...params);
}

function isTaskCancelled(taskId: string): boolean {
  const db = getDb();
  const row = db.prepare('SELECT status FROM ai_tasks WHERE id = ?').get(taskId) as { status: string } | undefined;
  return row?.status === 'CANCELLED';
}

function extractBlocksFromToolData(
  toolName: string,
  data: unknown,
  ragCitations: RAGCitation[],
  sqlQueries: string[]
): StructuredOutputBlock[] {
  const blocks: StructuredOutputBlock[] = [];
  if (!data || typeof data !== 'object') return blocks;
  const obj = data as Record<string, unknown>;

  if (toolName === 'orders.find_overdue' && Array.isArray(obj.orders)) {
    const orders = obj.orders as Array<Record<string, unknown>>;
    if (orders.length > 0) {
      blocks.push({
        type: 'table',
        title: `Đơn hàng POS quá hạn > ${obj.overdue_hours || 48} giờ (${orders.length} đơn)`,
        columns: [
          { key: 'order_code', label: 'Mã đơn' },
          { key: 'customer_name', label: 'Khách hàng' },
          { key: 'customer_tier', label: 'Hạng' },
          { key: 'status', label: 'Trạng thái' },
          { key: 'overdue_hours', label: 'Quá hạn (giờ)' },
          { key: 'total_vnd', label: 'Giá trị (VNĐ)' },
        ],
        rows: orders.map((o) => ({
          order_code: String(o.order_code || ''),
          customer_name: String(o.customer_name || ''),
          customer_tier: String(o.customer_tier || ''),
          status: String(o.status || ''),
          overdue_hours: Number(o.overdue_hours || 0),
          total_vnd: Number(o.total_vnd || 0),
        })),
      });
    }
  } else if (toolName === 'orders.list' && Array.isArray(obj.orders)) {
    const orders = obj.orders as Array<Record<string, unknown>>;
    if (orders.length > 0) {
      blocks.push({
        type: 'table',
        title: `Danh sách đơn hàng POS (${orders.length})`,
        columns: [
          { key: 'order_code', label: 'Mã đơn' },
          { key: 'customer_name', label: 'Khách hàng' },
          { key: 'status', label: 'Trạng thái' },
          { key: 'total_vnd', label: 'Giá trị (VNĐ)' },
        ],
        rows: orders.slice(0, 10).map((o) => ({
          order_code: String(o.order_code || ''),
          customer_name: String(o.customer_name || ''),
          status: String(o.status || ''),
          total_vnd: Number(o.total_vnd || 0),
        })),
      });
    }
  } else if (toolName === 'products.find_low_stock' && Array.isArray(obj.products)) {
    const prods = obj.products as Array<Record<string, unknown>>;
    if (prods.length > 0) {
      blocks.push({
        type: 'table',
        title: `Thiết bị POS dưới ngưỡng tồn kho (${prods.length} SKU)`,
        columns: [
          { key: 'sku', label: 'SKU' },
          { key: 'name', label: 'Tên thiết bị' },
          { key: 'stock', label: 'Tồn' },
          { key: 'min_stock', label: 'Tối thiểu' },
          { key: 'suggested_restock', label: 'Đề xuất nhập' },
        ],
        rows: prods.map((p) => ({
          sku: String(p.sku || ''),
          name: String(p.name || ''),
          stock: Number(p.stock || 0),
          min_stock: Number(p.min_stock || 0),
          suggested_restock: Number(p.suggested_restock || 0),
        })),
      });
    }
  } else if (toolName === 'products.list' && Array.isArray(obj.products)) {
    const prods = obj.products as Array<Record<string, unknown>>;
    if (prods.length > 0) {
      blocks.push({
        type: 'table',
        title: `Danh sách thiết bị POS (${prods.length} SKU)`,
        columns: [
          { key: 'sku', label: 'SKU' },
          { key: 'name', label: 'Tên sản phẩm' },
          { key: 'stock', label: 'Tồn kho' },
          { key: 'sold_30d', label: 'Bán 30 ngày' },
          { key: 'price_vnd', label: 'Giá bán (VNĐ)' },
        ],
        rows: prods.slice(0, 12).map((p) => ({
          sku: String(p.sku || ''),
          name: String(p.name || ''),
          stock: Number(p.stock || 0),
          sold_30d: Number(p.sold_30d || 0),
          price_vnd: Number(p.price_vnd || 0),
        })),
      });
    }
  } else if (toolName === 'reports.revenue_summary') {
    const overview = obj.overview as Record<string, number> | undefined;
    const byCat = obj.by_category as Array<{ category: string; revenue_vnd: number }> | undefined;
    if (overview) {
      blocks.push({
        type: 'kpi_grid',
        title: `Tổng quan doanh thu ${obj.period_days || 30} ngày`,
        items: [
          {
            label: 'Doanh thu tổng',
            value: `${(Number(overview.gross_revenue_vnd || 0) / 1_000_000).toFixed(1)}M đ`,
            tone: 'positive',
          },
          { label: 'Tổng đơn hàng', value: overview.total_orders ?? 0, tone: 'neutral' },
          {
            label: 'Tỷ lệ hủy đơn',
            value: `${overview.cancellation_rate_pct ?? 0}%`,
            tone: (overview.cancellation_rate_pct ?? 0) > 15 ? 'warning' : 'neutral',
          },
          {
            label: 'Đơn quá hạn >48h',
            value: overview.overdue_orders_count ?? 0,
            tone: (overview.overdue_orders_count ?? 0) > 0 ? 'danger' : 'positive',
          },
        ],
      });
    }
    if (byCat && byCat.length > 0) {
      blocks.push({
        type: 'chart',
        title: 'Doanh thu theo danh mục thiết bị POS',
        chart_type: 'bar',
        x_key: 'category',
        y_key: 'revenue_vnd',
        series_label: 'Doanh thu (VNĐ)',
        data: byCat.map((c) => ({ category: c.category, revenue_vnd: c.revenue_vnd })),
      });
    }
  } else if (toolName === 'customers.get_vip_analysis') {
    const byTier = obj.by_tier as Array<{ tier: string; customer_count: number; total_revenue: number }> | undefined;
    const top = obj.top_customers as Array<Record<string, unknown>> | undefined;
    if (byTier && byTier.length > 0) {
      blocks.push({
        type: 'chart',
        title: 'Doanh thu theo phân hạng khách hàng POS',
        chart_type: 'pie',
        x_key: 'tier',
        y_key: 'total_revenue',
        series_label: 'Doanh thu',
        data: byTier.map((t) => ({ tier: t.tier, total_revenue: t.total_revenue })),
      });
    }
    if (top && top.length > 0) {
      blocks.push({
        type: 'table',
        title: 'Top 5 khách hàng chiến lược',
        columns: [
          { key: 'name', label: 'Khách hàng' },
          { key: 'tier', label: 'Hạng' },
          { key: 'city', label: 'Khu vực' },
          { key: 'orders_count', label: 'Số đơn' },
          { key: 'total_spent_vnd', label: 'Tổng chi tiêu (VNĐ)' },
        ],
        rows: top.map((c) => ({
          name: String(c.name || ''),
          tier: String(c.tier || ''),
          city: String(c.city || ''),
          orders_count: Number(c.orders_count || 0),
          total_spent_vnd: Number(c.total_spent_vnd || 0),
        })),
      });
    }
  } else if (toolName === 'data.query_sql') {
    const sqlRes = data as TextToSQLResult;
    if (sqlRes.sql) sqlQueries.push(sqlRes.sql);
    if (sqlRes.rows && sqlRes.rows.length > 0) {
      if (sqlRes.suggested_chart !== 'table' && sqlRes.x_key && sqlRes.y_key) {
        const numericCheck = Number(sqlRes.rows[0][sqlRes.y_key]);
        if (!Number.isNaN(numericCheck)) {
          blocks.push({
            type: 'chart',
            title: `Biểu đồ từ Text-to-SQL (${sqlRes.suggested_chart})`,
            chart_type: sqlRes.suggested_chart,
            x_key: sqlRes.x_key,
            y_key: sqlRes.y_key,
            series_label: sqlRes.y_key,
            data: sqlRes.rows.slice(0, 12).map((r) => ({
              [sqlRes.x_key!]: String(r[sqlRes.x_key!] ?? ''),
              [sqlRes.y_key!]: Number(r[sqlRes.y_key!] ?? 0),
            })),
          });
        }
      }
      blocks.push({
        type: 'table',
        title: `Kết quả truy vấn SQL (${sqlRes.rows.length} dòng)`,
        columns: sqlRes.columns.map((c) => ({ key: c, label: c })),
        rows: sqlRes.rows.slice(0, 20),
      });
    }
  } else if (toolName === 'knowledge.search' && Array.isArray(obj.hits)) {
    const hits = obj.hits as RAGCitation[];
    ragCitations.push(...hits);
    if (hits.length > 0) {
      blocks.push({
        type: 'table',
        title: 'Tài liệu nội bộ tìm thấy (RAG Hybrid Search)',
        columns: [
          { key: 'doc_id', label: 'Mã tài liệu' },
          { key: 'title', label: 'Tiêu đề' },
          { key: 'score', label: 'Điểm Hybrid' },
          { key: 'excerpt', label: 'Đoạn trích' },
        ],
        rows: hits.map((h) => ({
          doc_id: h.doc_id,
          title: h.title,
          score: h.score,
          excerpt: h.excerpt.slice(0, 140) + (h.excerpt.length > 140 ? '…' : ''),
        })),
      });
    }
  } else if (toolName === 'workflows.create_from_nl' && Array.isArray(obj.nodes)) {
    blocks.push({
      type: 'workflow',
      workflow_id: String(obj.id || ''),
      name: String(obj.name || 'Quy trình tự động mới'),
      description: String(obj.description || ''),
      nodes: obj.nodes as never,
    });
    blocks.push({
      type: 'navigation',
      label: 'Mở AI Workflow Builder để chạy thử',
      href: '/workflows',
      description: 'Xem sơ đồ node và thực thi quy trình vừa tạo',
    });
  }

  return blocks;
}

export async function runAgentLifecycle(options: {
  taskId: string;
  request: NormalizedAIRequest;
  context: ResolvedContext;
  selectedAgent: string;
}): Promise<AITaskRecord> {
  const { taskId, request, context, selectedAgent } = options;
  const startedAt = Date.now();
  const toolTraces: ToolCallTrace[] = [];
  const ragCitations: RAGCitation[] = [];
  const sqlQueries: string[] = [];
  const llmCalls: XRayTrace['llm_calls'] = [];
  const outputBlocks: StructuredOutputBlock[] = [];
  let planSteps: PlanStep[] = [];

  try {
    publishTaskEvent(taskId, 'task.started', { agent: selectedAgent, actor: context.actor.id });

    // 1. PLANNING
    updateTaskDb(taskId, { status: 'PLANNING' });
    const planRes = await generateExecutionPlan({
      goal: request.input.content,
      context,
      selectedAgent,
    });
    planSteps = planRes.steps;
    llmCalls.push({ stage: 'Planner', ...planRes.llm_meta });
    updateTaskDb(taskId, { plan: planSteps });
    publishTaskEvent(taskId, 'planning.done', { steps: planSteps });

    if (request.execution_mode === 'plan_only') {
      outputBlocks.push({ type: 'plan', title: 'Kế hoạch thực thi đề xuất', steps: planSteps });
      const trace = buildTrace(
        request,
        context,
        selectedAgent,
        { flagged: false },
        planSteps,
        toolTraces,
        ragCitations,
        sqlQueries,
        llmCalls,
        Date.now() - startedAt,
        outputBlocks
      );
      updateTaskDb(taskId, { status: 'COMPLETED', outputs: outputBlocks, trace });
      publishTaskEvent(taskId, 'task.completed', { mode: 'plan_only' });
      return readTask(taskId)!;
    }

    if (isTaskCancelled(taskId)) {
      return readTask(taskId)!;
    }

    // 2. RUNNING (Tool Calling Loop with DeepSeek)
    updateTaskDb(taskId, { status: 'RUNNING' });

    const memoryPrompt =
      context.relevant_memories.length > 0
        ? `\nQuy tắc & Trí nhớ hệ thống (Persistent Memory):\n${context.relevant_memories
            .map((m) => `- [${m.key}] ${m.content}`)
            .join('\n')}`
        : '';

    const selectedCtxPrompt =
      context.hydrated_records.length > 0
        ? `\nBản ghi người dùng đang chọn trên giao diện:\n${JSON.stringify(context.hydrated_records)}`
        : '';

    const systemPrompt = `Bạn là "${selectedAgent}" của hệ thống POSMart AI-Native Admin (bán máy POS, máy in bill, máy quét mã vạch, phần mềm POS).
Ngữ cảnh hiện tại:
- Người dùng: ${context.actor.name} (role: ${context.actor.role})
- Trang đang mở: ${context.page}
- Bộ lọc đang bật: ${JSON.stringify(context.active_filters)}
- Chính sách tự động hóa: ${context.policy_mode}
- Tóm tắt nhanh: ${context.operational_snapshot.overdue_orders_count} đơn quá hạn >48h, ${context.operational_snapshot.low_stock_count} SKU tồn kho thấp.${memoryPrompt}${selectedCtxPrompt}

Nguyên tắc bắt buộc:
1. Không tự bịa số liệu! Luôn gọi Tool phù hợp để lấy dữ liệu thật từ database SQLite.
2. Nếu câu hỏi liên quan thống kê/truy vấn tùy biến SQL phức tạp -> gọi \`data.query_sql\`.
3. Nếu câu hỏi liên quan chính sách bảo hành, chiết khấu, quy trình -> gọi \`knowledge.search\`.
4. Nếu người dùng yêu cầu hủy đơn hoặc gửi thông báo hàng loạt cho khách hàng -> vẫn gọi tool tương ứng để Tool Gateway chuyển sang quy trình phê duyệt (Approval Center).
5. Khi trả lời cuối cùng, hãy viết rõ ràng bằng Tiếng Việt, có bullet tóm tắt kết quả và đề xuất bước tiếp theo.`;

    const messages: ChatMessage[] = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: request.input.content },
    ];

    const availableTools = getOpenAIToolsForActor();
    let finalAssistantText = '';
    let hasPendingApproval = false;

    for (let round = 0; round < 5; round++) {
      if (isTaskCancelled(taskId)) {
        return readTask(taskId)!;
      }

      const llmResp = await callDeepSeek({
        messages,
        tools: availableTools,
        temperature: 0.15,
      });

      llmCalls.push({
        stage: `Agent Round ${round + 1}`,
        model: llmResp.model,
        duration_ms: llmResp.duration_ms,
        prompt_tokens: llmResp.usage?.prompt_tokens,
        completion_tokens: llmResp.usage?.completion_tokens,
        total_tokens: llmResp.usage?.total_tokens,
        mode: llmResp.mode,
      });

      if (llmResp.mode === 'mock') {
        finalAssistantText = llmResp.content;
        break;
      }

      if (!llmResp.tool_calls || llmResp.tool_calls.length === 0) {
        finalAssistantText = llmResp.content;
        break;
      }

      // Append assistant message with tool_calls
      messages.push({
        role: 'assistant',
        content: llmResp.content || null,
        tool_calls: llmResp.tool_calls,
      });

      for (const tc of llmResp.tool_calls) {
        const canonicalToolName = fromLLMToolName(tc.function.name);
        let parsedArgs: Record<string, unknown> = {};
        try {
          parsedArgs = tc.function.arguments ? JSON.parse(tc.function.arguments) : {};
        } catch {
          parsedArgs = {};
        }

        publishTaskEvent(taskId, 'tool.called', {
          tool_name: canonicalToolName,
          arguments: parsedArgs,
        });

        const gwRes = await invokeToolThroughGateway({
          taskId,
          actor: context.actor,
          triggerSource: request.source,
          toolName: canonicalToolName,
          rawArgs: parsedArgs,
        });

        toolTraces.push(gwRes.trace);
        publishTaskEvent(taskId, 'tool.completed', {
          tool_name: canonicalToolName,
          status: gwRes.trace.status,
          policy_decision: gwRes.trace.policy_decision,
          duration_ms: gwRes.trace.duration_ms,
        });

        if (gwRes.trace.status === 'executed' && gwRes.data) {
          const derivedBlocks = extractBlocksFromToolData(canonicalToolName, gwRes.data, ragCitations, sqlQueries);
          outputBlocks.push(...derivedBlocks);
        }

        if (gwRes.trace.status === 'awaiting_approval' && gwRes.approval) {
          hasPendingApproval = true;
          publishTaskEvent(taskId, 'approval.required', {
            approval_id: gwRes.approval.id,
            tool_name: gwRes.approval.tool_name,
          });
          outputBlocks.push({
            type: 'approval',
            approval_id: gwRes.approval.id,
            tool_name: gwRes.approval.tool_name,
            risk_level: gwRes.approval.risk_level,
            affected_records: gwRes.approval.affected_records,
            reason: gwRes.approval.reason,
            message: `Yêu cầu phê duyệt chạy tool "${gwRes.approval.tool_name}" (${gwRes.approval.affected_records} đối tượng)`,
            arguments: gwRes.approval.arguments,
            before_state: gwRes.approval.before_state,
            after_preview: gwRes.approval.after_preview,
            status: 'pending',
          });
        }

        if (gwRes.trace.status === 'denied') {
          outputBlocks.push({
            type: 'alert',
            severity: 'critical',
            title: `Policy / RBAC từ chối: ${gwRes.trace.tool_name}`,
            message: gwRes.trace.policy_reason,
            recommended_action: 'Kiểm tra vai trò RBAC hoặc chuyển sang tài khoản Super Admin để test lại.',
          });
        }

        const toolResponsePayload =
          gwRes.trace.status === 'executed'
            ? gwRes.data
            : gwRes.trace.status === 'awaiting_approval'
              ? {
                  status: 'awaiting_approval',
                  approval_id: gwRes.approval?.id,
                  message: 'Hành động đang chờ con người phê duyệt tại AI Approval Center. Không tự thử lại.',
                }
              : {
                  status: gwRes.trace.status,
                  error: gwRes.trace.error || gwRes.trace.policy_reason,
                };

        messages.push({
          role: 'tool',
          tool_call_id: tc.id,
          name: tc.function.name,
          content: JSON.stringify(toolResponsePayload).slice(0, 12000),
        });
      }
    }

    // 3. VERIFYING & FINAL STRUCTURED OUTPUT
    updateTaskDb(taskId, { status: 'VERIFYING' });
    publishTaskEvent(taskId, 'verifying', { tool_calls: toolTraces.length });

    const finalizedSteps = planSteps.map((step, idx) => {
      const matchedCall = toolTraces.find((t) => step.tool_hint && t.tool_name === step.tool_hint);
      if (matchedCall) {
        return {
          ...step,
          status:
            matchedCall.status === 'executed'
              ? ('done' as const)
              : matchedCall.status === 'awaiting_approval'
                ? ('awaiting_approval' as const)
                : ('failed' as const),
        };
      }
      return {
        ...step,
        status: hasPendingApproval && idx === planSteps.length - 1 ? ('awaiting_approval' as const) : ('done' as const),
      };
    });

    const finalBlocks: StructuredOutputBlock[] = [];
    if (finalAssistantText) {
      finalBlocks.push({ type: 'text', content: finalAssistantText });
    }
    if (finalizedSteps.length > 0) {
      finalBlocks.push({ type: 'plan', title: 'Tiến độ kế hoạch thực thi', steps: finalizedSteps });
    }
    finalBlocks.push(...outputBlocks);

    const sanitized = sanitizeOutputBlocks(finalBlocks);
    const finalStatus: TaskStatus = hasPendingApproval ? 'AWAITING_APPROVAL' : 'COMPLETED';

    const trace = buildTrace(
      request,
      context,
      selectedAgent,
      { flagged: false },
      finalizedSteps,
      toolTraces,
      ragCitations,
      sqlQueries,
      llmCalls,
      Date.now() - startedAt,
      sanitized
    );

    updateTaskDb(taskId, {
      status: finalStatus,
      plan: finalizedSteps,
      outputs: sanitized,
      trace,
    });

    if (finalStatus === 'COMPLETED') {
      publishTaskEvent(taskId, 'task.completed', { duration_ms: trace.total_duration_ms });
    }

    return readTask(taskId)!;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Lỗi không xác định khi chạy Agent';
    const trace = buildTrace(
      request,
      context,
      selectedAgent,
      { flagged: false },
      planSteps,
      toolTraces,
      ragCitations,
      sqlQueries,
      llmCalls,
      Date.now() - startedAt,
      outputBlocks
    );
    updateTaskDb(taskId, {
      status: 'FAILED',
      error: message,
      outputs: [{ type: 'alert', severity: 'critical', title: 'Lỗi thực thi AI Task', message }],
      trace,
    });
    publishTaskEvent(taskId, 'task.failed', { error: message });
    return readTask(taskId)!;
  }
}

function buildTrace(
  normalized_request: NormalizedAIRequest,
  resolved_context: ResolvedContext,
  selected_agent: string,
  injection_check: { flagged: boolean; reason?: string },
  plan: PlanStep[],
  tool_calls: ToolCallTrace[],
  rag_citations: RAGCitation[],
  sql_queries: string[],
  llm_calls: XRayTrace['llm_calls'],
  total_duration_ms: number,
  structured_outputs: StructuredOutputBlock[]
): XRayTrace {
  return {
    normalized_request,
    resolved_context,
    selected_agent,
    injection_check,
    plan,
    tool_calls,
    rag_citations,
    sql_queries,
    llm_calls,
    total_duration_ms,
    structured_outputs,
  };
}

export function readTask(taskId: string): AITaskRecord | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM ai_tasks WHERE id = ?').get(taskId) as
    | {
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
      }
    | undefined;

  if (!row) return null;
  return {
    id: row.id,
    source: row.source as AITaskRecord['source'],
    agent_name: row.agent_name,
    actor_id: row.actor_id,
    prompt: row.prompt,
    status: row.status as TaskStatus,
    plan: JSON.parse(row.plan_json || '[]'),
    outputs: JSON.parse(row.outputs_json || '[]'),
    trace: row.trace_json ? JSON.parse(row.trace_json) : null,
    error: row.error,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}
