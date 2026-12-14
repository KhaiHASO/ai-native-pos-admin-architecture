import { getDb } from '@/infrastructure/database/db';
import { ensureSeeded } from '@/infrastructure/database/seed';
import type { AITaskRecord, PlanStep, StructuredOutputBlock, TaskStatus, XRayTrace } from '@/types/ai';
import { callDeepSeek } from '../gateway/deepseek';
import { buildResolvedContext } from '../context/context-engine';
import { normalizeInputRequest } from '../orchestrator/orchestrator';
import { detectPromptInjection } from '../policies/policy-engine';
import { logAudit } from '../audit/audit-service';
import { invokeToolThroughGateway } from '../tools/gateway';
import { readTask } from '../agents/agent-runner';
import type { CreateProductInput } from '@/modules/products/service';
import type { ParsedDocumentResult } from './document-parser';

export interface ExtractedProductCandidate extends CreateProductInput {
  confidence: number;
  warnings: string[];
}

export async function extractProductsFromDocument(parsed: ParsedDocumentResult): Promise<{
  products: ExtractedProductCandidate[];
  summary: string;
  llm_meta: {
    model: string;
    duration_ms: number;
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
    mode: 'live_deepseek' | 'mock';
  };
}> {
  const llm = await callDeepSeek({
    responseFormat: 'json_object',
    temperature: 0.1,
    maxTokens: 4096,
    messages: [
      {
        role: 'system',
        content: `Bạn là AI Product Ingestion Agent cho hệ thống bán thiết bị POS (POSMart).
Nhiệm vụ: Đọc nội dung tài liệu (từ Word, PDF, Excel, CSV hoặc văn bản) và trích xuất CHÍNH XÁC tất cả sản phẩm cần nhập kho.

Quy tắc bắt buộc:
1. Chuẩn hóa tiền tệ sang số nguyên VNĐ (ví dụ: "13.500.000đ" -> 13500000, "4,85 triệu" -> 4850000).
2. Giữ nguyên link ảnh (URL bắt đầu bằng http:// hoặc https://) gắn đúng với từng sản phẩm vào trường "image_url". Nếu tài liệu không có link ảnh riêng cho sản phẩm đó, đặt null.
3. Nếu thiếu SKU thì tự tạo SKU chuẩn dạng POS-XXX viết hoa không dấu.
4. Nếu thiếu giá vốn (cost_vnd) -> ước lượng bằng 72% price_vnd. Nếu thiếu min_stock -> mặc định 5. Nếu thiếu bảo hành (warranty_months) -> mặc định 12.
5. Danh mục gợi ý: "Máy POS Để Bàn", "Máy POS Cầm Tay", "Máy In Hóa Đơn", "Máy Quét Mã Vạch", "Phụ Kiện POS", "Vật Tư Tiêu Hao", "Phần Mềm POS".

Trả về JSON đúng định dạng:
{
  "summary": "Tóm tắt ngắn gọn số lượng sản phẩm trích xuất được",
  "products": [
    {
      "sku": "STRING",
      "name": "STRING",
      "category": "STRING",
      "brand": "STRING",
      "price_vnd": 0,
      "cost_vnd": 0,
      "stock": 0,
      "min_stock": 5,
      "warranty_months": 12,
      "image_url": "https://... hoặc null",
      "description": "Mô tả ngắn sản phẩm",
      "confidence": 0.95,
      "warnings": []
    }
  ]
}`,
      },
      {
        role: 'user',
        content: `Tên file: ${parsed.filename} (Định dạng: ${parsed.format})
Các link URL phát hiện trong file: ${JSON.stringify(parsed.detected_urls)}

Nội dung tài liệu:
${parsed.text.slice(0, 14000)}`,
      },
    ],
  });

  if (llm.mode === 'mock') {
    return {
      summary: '[Mock Mode] Đã trích xuất 1 sản phẩm mẫu.',
      products: [
        {
          sku: 'POS-MOCK-01',
          name: 'Máy POS Mẫu (Mock)',
          category: 'Máy POS Để Bàn',
          brand: 'Sunmi',
          price_vnd: 9900000,
          cost_vnd: 7100000,
          stock: 10,
          min_stock: 5,
          warranty_months: 12,
          image_url: parsed.detected_image_urls[0] || '/images/pos-terminal.svg',
          description: 'Sản phẩm tạo từ Mock Mode',
          confidence: 0.9,
          warnings: [],
        },
      ],
      llm_meta: {
        model: llm.model,
        duration_ms: llm.duration_ms,
        mode: llm.mode,
      },
    };
  }

  const parsedJson = JSON.parse(llm.content) as {
    summary?: string;
    products?: Array<Partial<ExtractedProductCandidate>>;
  };

  const products: ExtractedProductCandidate[] = (parsedJson.products || []).map((p, idx) => {
    const price = Math.max(0, Math.round(Number(p.price_vnd || 0)));
    const warnings: string[] = Array.isArray(p.warnings) ? [...p.warnings] : [];
    if (!p.image_url) {
      warnings.push('Không tìm thấy link ảnh riêng — dùng ảnh mặc định');
    }
    return {
      sku: String(p.sku || `POS-IMP-${Date.now().toString().slice(-4)}-${idx + 1}`).trim(),
      name: String(p.name || `Thiết bị POS #${idx + 1}`).trim(),
      category: String(p.category || 'Máy POS Để Bàn').trim(),
      brand: String(p.brand || 'POSMart').trim(),
      price_vnd: price,
      cost_vnd: Math.max(0, Math.round(Number(p.cost_vnd ?? price * 0.72))),
      stock: Math.max(0, Math.round(Number(p.stock ?? 10))),
      min_stock: Math.max(0, Math.round(Number(p.min_stock ?? 5))),
      warranty_months: Math.max(0, Math.round(Number(p.warranty_months ?? 12))),
      image_url: p.image_url ? String(p.image_url).trim() : null,
      description: p.description ? String(p.description).trim() : null,
      confidence: Number(p.confidence ?? 0.92),
      warnings,
    };
  });

  return {
    summary: parsedJson.summary || `Đã trích xuất ${products.length} sản phẩm từ ${parsed.filename}.`,
    products,
    llm_meta: {
      model: llm.model,
      duration_ms: llm.duration_ms,
      prompt_tokens: llm.usage?.prompt_tokens,
      completion_tokens: llm.usage?.completion_tokens,
      total_tokens: llm.usage?.total_tokens,
      mode: llm.mode,
    },
  };
}

export async function ingestProductsFromDocument(options: {
  parsed: ParsedDocumentResult;
  mode: 'auto_import' | 'preview_only';
  userId: string;
  confirmedProducts?: CreateProductInput[];
}): Promise<{
  task: AITaskRecord;
  extracted_products: ExtractedProductCandidate[];
  gateway_status: 'preview_only' | 'executed' | 'awaiting_approval' | 'denied' | 'failed';
  approval_id?: string;
}> {
  ensureSeeded();
  const startedAt = Date.now();
  const request = normalizeInputRequest({
    prompt: `Nhập sản phẩm tự động từ tài liệu "${options.parsed.filename}" (${options.parsed.format.toUpperCase()})`,
    source: 'document',
    user_id: options.userId,
    context: { current_page: '/products', selected_records: [], active_filters: {} },
    document_meta: {
      filename: options.parsed.filename,
      size: options.parsed.text.length,
    },
  });
  const context = buildResolvedContext(request);

  const db = getDb();
  const taskId = `TASK-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO ai_tasks (id, source, agent_name, actor_id, prompt, status, plan_json, outputs_json, created_at, updated_at)
     VALUES (?, 'document', 'Product Ingestion Agent', ?, ?, 'RUNNING', '[]', '[]', ?, ?)`
  ).run(taskId, context.actor.id, request.input.content, now, now);

  // 1. Prompt Injection Guard on untrusted uploaded document text
  const injection = detectPromptInjection(options.parsed.text);
  if (injection.flagged) {
    const blockedOutputs: StructuredOutputBlock[] = [
      {
        type: 'alert',
        severity: 'critical',
        title: 'AI Governance: Chặn Prompt Injection trong tài liệu tải lên',
        message: injection.reason || 'Tài liệu chứa chỉ dẫn độc hại.',
      },
    ];
    const trace: XRayTrace = {
      normalized_request: request,
      resolved_context: context,
      selected_agent: 'Product Ingestion Agent',
      injection_check: injection,
      plan: [],
      tool_calls: [],
      rag_citations: [],
      sql_queries: [],
      llm_calls: [],
      total_duration_ms: Date.now() - startedAt,
      structured_outputs: blockedOutputs,
    };
    db.prepare(
      `UPDATE ai_tasks SET status = 'FAILED', outputs_json = ?, trace_json = ?, error = ?, updated_at = ? WHERE id = ?`
    ).run(JSON.stringify(blockedOutputs), JSON.stringify(trace), injection.reason || 'Blocked', new Date().toISOString(), taskId);

    logAudit({
      task_id: taskId,
      actor_id: context.actor.id,
      trigger_source: 'document_upload',
      tool_name: 'governance.document_injection_guard',
      arguments: { filename: options.parsed.filename },
      policy_decision: 'blocked_prompt_injection',
      risk_level: 'forbidden',
      rollback_supported: false,
    });

    return {
      task: readTask(taskId)!,
      extracted_products: [],
      gateway_status: 'denied',
    };
  }

  // 2. Extract products with DeepSeek (unless confirmedProducts already passed from preview)
  let extracted: ExtractedProductCandidate[] = [];
  let summary = '';
  const llmCalls: XRayTrace['llm_calls'] = [];

  if (options.confirmedProducts && options.confirmedProducts.length > 0) {
    extracted = options.confirmedProducts.map((p) => ({ ...p, confidence: 1, warnings: [] }));
    summary = `Xác nhận nhập ${extracted.length} sản phẩm từ ${options.parsed.filename}.`;
  } else {
    const extRes = await extractProductsFromDocument(options.parsed);
    extracted = extRes.products;
    summary = extRes.summary;
    llmCalls.push({ stage: 'Document Product Extraction', ...extRes.llm_meta });
  }

  const planSteps: PlanStep[] = [
    {
      id: 'step_1',
      title: `Đọc & trích xuất văn bản + URL ảnh từ ${options.parsed.filename} (${options.parsed.format})`,
      reasoning: `Phát hiện ${options.parsed.detected_image_urls.length} link ảnh trong tài liệu.`,
      risk: 'read',
      status: 'done',
    },
    {
      id: 'step_2',
      title: `AI chuẩn hóa ${extracted.length} sản phẩm theo schema POSMart`,
      reasoning: summary,
      risk: 'read',
      status: 'done',
    },
    {
      id: 'step_3',
      title: 'Gọi Tool products.bulk_create qua Tool Gateway (RBAC + Policy + Audit)',
      tool_hint: 'products.bulk_create',
      reasoning: 'Lưu sản phẩm vào SQLite kèm snapshot hỗ trợ Rollback.',
      risk: 'medium',
      status: options.mode === 'preview_only' ? 'pending' : 'done',
    },
  ];

  const extractedTableBlock: StructuredOutputBlock = {
    type: 'table',
    title: `Sản phẩm trích xuất từ ${options.parsed.filename} (${extracted.length} SKU)`,
    columns: [
      { key: 'sku', label: 'SKU' },
      { key: 'name', label: 'Tên sản phẩm' },
      { key: 'brand', label: 'Hãng' },
      { key: 'price_vnd', label: 'Giá bán (VNĐ)' },
      { key: 'stock', label: 'Tồn' },
      { key: 'image_url', label: 'Link ảnh' },
    ],
    rows: extracted.map((p) => ({
      sku: p.sku,
      name: p.name,
      brand: p.brand,
      price_vnd: p.price_vnd,
      stock: p.stock,
      image_url: p.image_url || '(mặc định)',
    })),
  };

  if (options.mode === 'preview_only' || extracted.length === 0) {
    const outputs: StructuredOutputBlock[] = [
      {
        type: 'text',
        content:
          extracted.length === 0
            ? `Không tìm thấy sản phẩm nào trong tài liệu **${options.parsed.filename}**.`
            : `### Đã trích xuất ${extracted.length} sản phẩm từ \`${options.parsed.filename}\`\n\n${summary}\n\nBạn có thể kiểm tra lại thông tin và link ảnh rồi bấm xác nhận lưu.`,
      },
      { type: 'plan', title: 'Tiến độ trích xuất tài liệu', steps: planSteps },
      ...(extracted.length > 0 ? [extractedTableBlock] : []),
    ];

    const trace: XRayTrace = {
      normalized_request: request,
      resolved_context: context,
      selected_agent: 'Product Ingestion Agent',
      injection_check: { flagged: false },
      plan: planSteps,
      tool_calls: [],
      rag_citations: [],
      sql_queries: [],
      llm_calls: llmCalls,
      total_duration_ms: Date.now() - startedAt,
      structured_outputs: outputs,
    };

    db.prepare(
      `UPDATE ai_tasks SET status = 'COMPLETED', plan_json = ?, outputs_json = ?, trace_json = ?, updated_at = ? WHERE id = ?`
    ).run(JSON.stringify(planSteps), JSON.stringify(outputs), JSON.stringify(trace), new Date().toISOString(), taskId);

    return {
      task: readTask(taskId)!,
      extracted_products: extracted,
      gateway_status: 'preview_only',
    };
  }

  // 3. Call Tool Gateway -> products.bulk_create
  const gwRes = await invokeToolThroughGateway({
    taskId,
    actor: context.actor,
    triggerSource: `document:${options.parsed.format}`,
    toolName: 'products.bulk_create',
    rawArgs: {
      items: extracted.map((p) => ({
        sku: p.sku,
        name: p.name,
        category: p.category,
        brand: p.brand,
        price_vnd: p.price_vnd,
        cost_vnd: p.cost_vnd,
        stock: p.stock,
        min_stock: p.min_stock,
        warranty_months: p.warranty_months,
        image_url: p.image_url,
        description: p.description,
      })),
    },
  });

  const outputs: StructuredOutputBlock[] = [];
  let taskStatus: TaskStatus = 'COMPLETED';
  let gatewayStatus: 'executed' | 'awaiting_approval' | 'denied' | 'failed' = 'executed';

  if (gwRes.trace.status === 'executed') {
    const data = gwRes.data as { created_count?: number; updated_count?: number };
    planSteps[2].status = 'done';
    outputs.push({
      type: 'text',
      content: `### Đã tự động nhập ${extracted.length} sản phẩm từ \`${options.parsed.filename}\`\n\n- **Thêm mới:** ${data.created_count ?? 0} SKU\n- **Cập nhật (trùng SKU):** ${data.updated_count ?? 0} SKU\n- **Link ảnh:** Đã lưu kèm URL ảnh vào database và hỗ trợ Hoàn tác (Rollback) trong Audit Log.`,
    });
    outputs.push({ type: 'plan', title: 'Tiến độ AI Ingestion', steps: planSteps });
    outputs.push(extractedTableBlock);
    outputs.push({
      type: 'navigation',
      label: 'Xem sản phẩm mới trong Kho hàng (/products)',
      href: '/products',
      description: 'Hiển thị đầy đủ ảnh, giá bán và tồn kho vừa nhập',
    });
    gatewayStatus = 'executed';
  } else if (gwRes.trace.status === 'awaiting_approval' && gwRes.approval) {
    taskStatus = 'AWAITING_APPROVAL';
    planSteps[2].status = 'awaiting_approval';
    outputs.push({
      type: 'text',
      content: `Đã trích xuất **${extracted.length} sản phẩm** từ \`${options.parsed.filename}\`. Vì đang bật chính sách **An toàn (Safe)**, hành động lưu vào database đang chờ phê duyệt.`,
    });
    outputs.push({ type: 'plan', title: 'Tiến độ AI Ingestion', steps: planSteps });
    outputs.push({
      type: 'approval',
      approval_id: gwRes.approval.id,
      tool_name: gwRes.approval.tool_name,
      risk_level: gwRes.approval.risk_level,
      affected_records: gwRes.approval.affected_records,
      reason: gwRes.approval.reason,
      message: `Phê duyệt nhập ${extracted.length} sản phẩm từ ${options.parsed.filename}`,
      arguments: gwRes.approval.arguments,
      before_state: gwRes.approval.before_state,
      after_preview: gwRes.approval.after_preview,
      status: 'pending',
    });
    outputs.push(extractedTableBlock);
    gatewayStatus = 'awaiting_approval';
  } else {
    taskStatus = 'FAILED';
    planSteps[2].status = 'failed';
    outputs.push({
      type: 'alert',
      severity: 'critical',
      title: `Tool Gateway từ chối: ${gwRes.trace.policy_decision}`,
      message: gwRes.trace.policy_reason || gwRes.trace.error || 'Không thể lưu sản phẩm.',
      recommended_action: 'Kiểm tra quyền RBAC (cần quyền products.update) hoặc tắt Kill Switch.',
    });
    outputs.push(extractedTableBlock);
    gatewayStatus = gwRes.trace.status === 'denied' ? 'denied' : 'failed';
  }

  const trace: XRayTrace = {
    normalized_request: request,
    resolved_context: context,
    selected_agent: 'Product Ingestion Agent',
    injection_check: { flagged: false },
    plan: planSteps,
    tool_calls: [gwRes.trace],
    rag_citations: [],
    sql_queries: [],
    llm_calls: llmCalls,
    total_duration_ms: Date.now() - startedAt,
    structured_outputs: outputs,
  };

  db.prepare(
    `UPDATE ai_tasks SET status = ?, plan_json = ?, outputs_json = ?, trace_json = ?, updated_at = ? WHERE id = ?`
  ).run(taskStatus, JSON.stringify(planSteps), JSON.stringify(outputs), JSON.stringify(trace), new Date().toISOString(), taskId);

  return {
    task: readTask(taskId)!,
    extracted_products: extracted,
    gateway_status: gatewayStatus,
    approval_id: gwRes.approval?.id,
  };
}
