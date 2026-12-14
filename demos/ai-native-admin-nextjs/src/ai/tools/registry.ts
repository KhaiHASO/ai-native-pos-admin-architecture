import { z } from 'zod';
import type { DemoUser, ToolRiskLevel } from '@/types/ai';
import type { OpenAIToolSchema } from '../gateway/deepseek';
import {
  cancelOrder,
  findOverdueOrders,
  getOrderById,
  listOrders,
  updateOrderStatus,
} from '@/modules/orders/service';
import {
  createProductsBatch,
  createRestockDraft,
  findLowStockProducts,
  getProductById,
  listProducts,
  updateProductStock,
  type CreateProductInput,
} from '@/modules/products/service';
import { getVipAnalysis, listCustomers } from '@/modules/customers/service';
import { getRevenueSummary } from '@/modules/reports/service';
import { runTextToSQL } from '../data-query/text-to-sql';
import { hybridSearchKnowledge } from '../knowledge/rag-service';
import { getDb } from '@/infrastructure/database/db';
import { emitSystemEvent } from '@/infrastructure/events/event-bus';

export interface RegisteredTool {
  name: string;
  description: string;
  category: 'orders' | 'products' | 'customers' | 'reports' | 'data' | 'knowledge' | 'notifications' | 'workflows' | 'security';
  requiredPermissions: string[];
  riskLevel: ToolRiskLevel;
  alwaysRequireApproval?: boolean;
  idempotent: boolean;
  rollbackSupported: boolean;
  timeoutMs: number;
  maxRetries: number;
  parametersJsonSchema: Record<string, unknown>;
  zodSchema: z.ZodTypeAny;
  previewChange?: (args: Record<string, unknown>) => {
    affected_records: number;
    before_state: unknown;
    after_preview: unknown;
  };
  execute: (
    args: Record<string, unknown>,
    actor: DemoUser
  ) => Promise<{
    data: unknown;
    before_state?: unknown;
    after_state?: unknown;
    sql_executed?: string;
  }>;
}

const tools: RegisteredTool[] = [
  {
    name: 'orders.list',
    description: 'Lấy danh sách đơn hàng POS theo trạng thái hoặc từ khóa tìm kiếm.',
    category: 'orders',
    requiredPermissions: ['orders.read'],
    riskLevel: 'read',
    idempotent: true,
    rollbackSupported: false,
    timeoutMs: 5000,
    maxRetries: 1,
    parametersJsonSchema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['all', 'pending', 'processing', 'shipping', 'completed', 'cancelled'] },
        search: { type: 'string' },
        limit: { type: 'integer', minimum: 1, maximum: 50 },
      },
    },
    zodSchema: z.object({
      status: z.enum(['all', 'pending', 'processing', 'shipping', 'completed', 'cancelled']).optional(),
      search: z.string().optional(),
      limit: z.number().int().min(1).max(50).optional(),
    }),
    execute: async (args) => {
      const orders = listOrders({
        status: args.status as string | undefined,
        search: args.search as string | undefined,
        limit: (args.limit as number | undefined) ?? 15,
      });
      return { data: { count: orders.length, orders } };
    },
  },
  {
    name: 'orders.find_overdue',
    description: 'Tìm các đơn hàng POS đang chờ/xử lý bị quá hạn vượt quá số giờ quy định (mặc định 48 giờ).',
    category: 'orders',
    requiredPermissions: ['orders.read'],
    riskLevel: 'read',
    idempotent: true,
    rollbackSupported: false,
    timeoutMs: 5000,
    maxRetries: 1,
    parametersJsonSchema: {
      type: 'object',
      properties: {
        overdue_hours: { type: 'integer', minimum: 1, description: 'Số giờ quá hạn tối thiểu, mặc định 48' },
      },
      required: ['overdue_hours'],
    },
    zodSchema: z.object({
      overdue_hours: z.coerce.number().int().min(1).default(48),
    }),
    execute: async (args) => {
      const hrs = Number(args.overdue_hours || 48);
      const orders = findOverdueOrders(hrs);
      return { data: { overdue_hours: hrs, count: orders.length, orders } };
    },
  },
  {
    name: 'orders.update_status',
    description: 'Cập nhật trạng thái một đơn hàng POS (pending, processing, shipping, completed). Hỗ trợ rollback.',
    category: 'orders',
    requiredPermissions: ['orders.update'],
    riskLevel: 'medium',
    idempotent: false,
    rollbackSupported: true,
    timeoutMs: 5000,
    maxRetries: 1,
    parametersJsonSchema: {
      type: 'object',
      properties: {
        order_id: { type: 'string', description: 'ID (O001) hoặc mã đơn (POS-2026-1001)' },
        status: { type: 'string', enum: ['pending', 'processing', 'shipping', 'completed'] },
        note: { type: 'string', description: 'Ghi chú lý do cập nhật' },
      },
      required: ['order_id', 'status'],
    },
    zodSchema: z.object({
      order_id: z.string().min(1),
      status: z.enum(['pending', 'processing', 'shipping', 'completed']),
      note: z.string().optional(),
    }),
    previewChange: (args) => {
      const current = getOrderById(String(args.order_id));
      return {
        affected_records: current ? 1 : 0,
        before_state: current ? { id: current.id, order_code: current.order_code, status: current.status, note: current.note } : null,
        after_preview: current ? { id: current.id, order_code: current.order_code, status: args.status, note: args.note || current.note } : null,
      };
    },
    execute: async (args) => {
      const { before, after } = updateOrderStatus(
        String(args.order_id),
        args.status as 'pending' | 'processing' | 'shipping' | 'completed',
        args.note as string | undefined
      );
      return {
        data: { updated: true, order: after },
        before_state: { id: before.id, order_code: before.order_code, status: before.status, note: before.note },
        after_state: { id: after.id, order_code: after.order_code, status: after.status, note: after.note },
      };
    },
  },
  {
    name: 'orders.cancel',
    description: 'Hủy một đơn hàng POS và tự động hoàn lại tồn kho. Rủi ro cao nên cần phê duyệt và có thể rollback.',
    category: 'orders',
    requiredPermissions: ['orders.update'],
    riskLevel: 'high',
    alwaysRequireApproval: true,
    idempotent: false,
    rollbackSupported: true,
    timeoutMs: 5000,
    maxRetries: 0,
    parametersJsonSchema: {
      type: 'object',
      properties: {
        order_id: { type: 'string', description: 'ID hoặc mã đơn hàng' },
        reason: { type: 'string', description: 'Lý do hủy đơn' },
      },
      required: ['order_id', 'reason'],
    },
    zodSchema: z.object({
      order_id: z.string().min(1),
      reason: z.string().min(3),
    }),
    previewChange: (args) => {
      const current = getOrderById(String(args.order_id));
      return {
        affected_records: current ? 1 : 0,
        before_state: current
          ? { id: current.id, order_code: current.order_code, status: current.status, total_vnd: current.total_vnd, items: current.items }
          : null,
        after_preview: current
          ? { id: current.id, order_code: current.order_code, status: 'cancelled', reason: args.reason }
          : null,
      };
    },
    execute: async (args) => {
      const { before, after } = cancelOrder(String(args.order_id), String(args.reason));
      return {
        data: { cancelled: true, order: after },
        before_state: { id: before.id, order_code: before.order_code, status: before.status, note: before.note, items: before.items },
        after_state: { id: after.id, order_code: after.order_code, status: after.status, note: after.note },
      };
    },
  },
  {
    name: 'products.list',
    description: 'Lấy danh sách máy POS, máy in bill, máy quét mã vạch và phụ kiện trong kho.',
    category: 'products',
    requiredPermissions: ['products.read'],
    riskLevel: 'read',
    idempotent: true,
    rollbackSupported: false,
    timeoutMs: 5000,
    maxRetries: 1,
    parametersJsonSchema: {
      type: 'object',
      properties: {
        category: { type: 'string' },
        search: { type: 'string' },
        low_stock_only: { type: 'boolean' },
      },
    },
    zodSchema: z.object({
      category: z.string().optional(),
      search: z.string().optional(),
      low_stock_only: z.boolean().optional(),
    }),
    execute: async (args) => {
      const products = listProducts({
        category: args.category as string | undefined,
        search: args.search as string | undefined,
        lowStockOnly: Boolean(args.low_stock_only),
      });
      return { data: { count: products.length, products } };
    },
  },
  {
    name: 'products.find_low_stock',
    description: 'Tìm các sản phẩm POS có tồn kho <= ngưỡng tối thiểu và tính toán số lượng đề xuất nhập.',
    category: 'products',
    requiredPermissions: ['products.read'],
    riskLevel: 'read',
    idempotent: true,
    rollbackSupported: false,
    timeoutMs: 5000,
    maxRetries: 1,
    parametersJsonSchema: { type: 'object', properties: {} },
    zodSchema: z.object({}),
    execute: async () => {
      const items = findLowStockProducts();
      return { data: { count: items.length, products: items } };
    },
  },
  {
    name: 'products.update_stock',
    description: 'Cập nhật số lượng tồn kho của một sản phẩm POS. Hỗ trợ hoàn tác (Rollback).',
    category: 'products',
    requiredPermissions: ['products.update'],
    riskLevel: 'medium',
    idempotent: true,
    rollbackSupported: true,
    timeoutMs: 5000,
    maxRetries: 1,
    parametersJsonSchema: {
      type: 'object',
      properties: {
        product_id: { type: 'string', description: 'ID (P001) hoặc SKU (POS-SUNMI-T2S)' },
        new_stock: { type: 'integer', minimum: 0, description: 'Số lượng tồn kho mới' },
      },
      required: ['product_id', 'new_stock'],
    },
    zodSchema: z.object({
      product_id: z.string().min(1),
      new_stock: z.coerce.number().int().min(0),
    }),
    previewChange: (args) => {
      const prod = getProductById(String(args.product_id));
      return {
        affected_records: prod ? 1 : 0,
        before_state: prod ? { id: prod.id, sku: prod.sku, name: prod.name, stock: prod.stock } : null,
        after_preview: prod ? { id: prod.id, sku: prod.sku, name: prod.name, stock: Number(args.new_stock) } : null,
      };
    },
    execute: async (args) => {
      const { before, after } = updateProductStock(String(args.product_id), Number(args.new_stock));
      return {
        data: { updated: true, product: after },
        before_state: { id: before.id, sku: before.sku, name: before.name, stock: before.stock },
        after_state: { id: after.id, sku: after.sku, name: after.name, stock: after.stock },
      };
    },
  },
  {
    name: 'products.bulk_create',
    description: 'Thêm mới hoặc cập nhật hàng loạt sản phẩm máy POS (kèm link ảnh và mô tả) trích xuất từ Word/PDF/Excel. Hỗ trợ Rollback.',
    category: 'products',
    requiredPermissions: ['products.update'],
    riskLevel: 'medium',
    idempotent: false,
    rollbackSupported: true,
    timeoutMs: 8000,
    maxRetries: 0,
    parametersJsonSchema: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              sku: { type: 'string' },
              name: { type: 'string' },
              category: { type: 'string' },
              brand: { type: 'string' },
              price_vnd: { type: 'integer', minimum: 0 },
              cost_vnd: { type: 'integer', minimum: 0 },
              stock: { type: 'integer', minimum: 0 },
              min_stock: { type: 'integer', minimum: 0 },
              warranty_months: { type: 'integer', minimum: 0 },
              image_url: { type: 'string' },
              description: { type: 'string' },
            },
            required: ['sku', 'name', 'category', 'brand', 'price_vnd', 'stock'],
          },
        },
      },
      required: ['items'],
    },
    zodSchema: z.object({
      items: z
        .array(
          z.object({
            sku: z.string().min(1),
            name: z.string().min(1),
            category: z.string().min(1),
            brand: z.string().min(1),
            price_vnd: z.coerce.number().min(0),
            cost_vnd: z.coerce.number().min(0).optional(),
            stock: z.coerce.number().int().min(0),
            min_stock: z.coerce.number().int().min(0).optional(),
            warranty_months: z.coerce.number().int().min(0).optional(),
            image_url: z.string().nullable().optional(),
            description: z.string().nullable().optional(),
          })
        )
        .min(1),
    }),
    previewChange: (args) => {
      const items = (args.items as CreateProductInput[]) || [];
      return {
        affected_records: items.length,
        before_state: { existing_skus_checked: items.map((i) => i.sku) },
        after_preview: items.map((i) => ({
          sku: i.sku,
          name: i.name,
          price_vnd: i.price_vnd,
          stock: i.stock,
          image_url: i.image_url,
        })),
      };
    },
    execute: async (args) => {
      const items = args.items as CreateProductInput[];
      const res = createProductsBatch(items);
      return {
        data: {
          created_count: res.created.length,
          updated_count: res.updated.length,
          created: res.created,
          updated: res.updated,
        },
        before_state: { updated_before: res.updated_before },
        after_state: { created_ids: res.created_ids, updated_ids: res.updated.map((u) => u.id) },
      };
    },
  },
  {
    name: 'products.create_restock_draft',
    description: 'Tạo bản nháp phiếu nhập hàng thiết bị POS từ danh sách product_id và quantity.',
    category: 'products',
    requiredPermissions: ['products.read'],
    riskLevel: 'low',
    idempotent: false,
    rollbackSupported: false,
    timeoutMs: 5000,
    maxRetries: 1,
    parametersJsonSchema: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              product_id: { type: 'string' },
              quantity: { type: 'integer', minimum: 1 },
            },
            required: ['product_id', 'quantity'],
          },
        },
      },
      required: ['items'],
    },
    zodSchema: z.object({
      items: z
        .array(
          z.object({
            product_id: z.string().min(1),
            quantity: z.coerce.number().int().min(1),
          })
        )
        .min(1),
    }),
    execute: async (args) => {
      const draft = createRestockDraft(args.items as Array<{ product_id: string; quantity: number }>);
      return { data: draft };
    },
  },
  {
    name: 'customers.list',
    description: 'Xem danh sách khách hàng mua máy POS (Enterprise, VIP, SMB).',
    category: 'customers',
    requiredPermissions: ['customers.read'],
    riskLevel: 'read',
    idempotent: true,
    rollbackSupported: false,
    timeoutMs: 5000,
    maxRetries: 1,
    parametersJsonSchema: {
      type: 'object',
      properties: {
        tier: { type: 'string', enum: ['all', 'VIP', 'Enterprise', 'SMB'] },
      },
    },
    zodSchema: z.object({
      tier: z.enum(['all', 'VIP', 'Enterprise', 'SMB']).optional(),
    }),
    execute: async (args) => {
      const customers = listCustomers(args.tier as string | undefined);
      return { data: { count: customers.length, customers } };
    },
  },
  {
    name: 'customers.get_vip_analysis',
    description: 'Phân tích doanh thu theo hạng khách hàng và Top 5 khách hàng VIP/Enterprise.',
    category: 'customers',
    requiredPermissions: ['customers.read'],
    riskLevel: 'read',
    idempotent: true,
    rollbackSupported: false,
    timeoutMs: 5000,
    maxRetries: 1,
    parametersJsonSchema: { type: 'object', properties: {} },
    zodSchema: z.object({}),
    execute: async () => {
      return { data: getVipAnalysis() };
    },
  },
  {
    name: 'reports.revenue_summary',
    description: 'Tổng hợp báo cáo doanh thu, tỷ lệ hủy đơn, danh mục và Top 5 sản phẩm POS bán chạy.',
    category: 'reports',
    requiredPermissions: ['reports.read'],
    riskLevel: 'read',
    idempotent: true,
    rollbackSupported: false,
    timeoutMs: 5000,
    maxRetries: 1,
    parametersJsonSchema: {
      type: 'object',
      properties: {
        days: { type: 'integer', minimum: 1, maximum: 365 },
      },
    },
    zodSchema: z.object({
      days: z.coerce.number().int().min(1).max(365).default(30),
    }),
    execute: async (args) => {
      return { data: getRevenueSummary(Number(args.days || 30)) };
    },
  },
  {
    name: 'data.query_sql',
    description: 'Dùng AI Text-to-SQL chuyển câu hỏi phân tích dữ liệu thành SQLite SELECT an toàn để thống kê hoặc vẽ biểu đồ.',
    category: 'data',
    requiredPermissions: ['reports.read'],
    riskLevel: 'read',
    idempotent: true,
    rollbackSupported: false,
    timeoutMs: 25000,
    maxRetries: 1,
    parametersJsonSchema: {
      type: 'object',
      properties: {
        question: { type: 'string', description: 'Câu hỏi phân tích dữ liệu bằng Tiếng Việt' },
      },
      required: ['question'],
    },
    zodSchema: z.object({
      question: z.string().min(3),
    }),
    execute: async (args) => {
      const result = await runTextToSQL(String(args.question));
      return { data: result, sql_executed: result.sql };
    },
  },
  {
    name: 'knowledge.search',
    description: 'Tìm kiếm quy định, chính sách bảo hành, chiết khấu VIP, quy trình xử lý đơn trễ bằng RAG Hybrid Search.',
    category: 'knowledge',
    requiredPermissions: ['knowledge.read'],
    riskLevel: 'read',
    idempotent: true,
    rollbackSupported: false,
    timeoutMs: 5000,
    maxRetries: 1,
    parametersJsonSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Từ khóa hoặc câu hỏi về chính sách POSMart' },
      },
      required: ['query'],
    },
    zodSchema: z.object({
      query: z.string().min(2),
    }),
    execute: async (args) => {
      const hits = hybridSearchKnowledge(String(args.query), 3);
      return { data: { query: args.query, hits } };
    },
  },
  {
    name: 'notifications.send_internal',
    description: 'Gửi cảnh báo/thông báo nội bộ tới đội vận hành hoặc mua hàng (ít rủi ro).',
    category: 'notifications',
    requiredPermissions: ['notifications.internal'],
    riskLevel: 'low',
    idempotent: false,
    rollbackSupported: false,
    timeoutMs: 5000,
    maxRetries: 1,
    parametersJsonSchema: {
      type: 'object',
      properties: {
        channel: { type: 'string', description: 'ops-team | procurement | sales-team' },
        title: { type: 'string' },
        message: { type: 'string' },
      },
      required: ['channel', 'title', 'message'],
    },
    zodSchema: z.object({
      channel: z.string().min(1),
      title: z.string().min(1),
      message: z.string().min(1),
    }),
    execute: async (args) => {
      const db = getDb();
      const id = `ALT-${Date.now().toString().slice(-6)}`;
      db.prepare(
        `INSERT INTO ai_alerts (id, event_id, severity, title, analysis, recommended_action, status, created_at)
         VALUES (?, NULL, 'info', ?, ?, ?, 'open', ?)`
      ).run(id, `[${args.channel}] ${args.title}`, String(args.message), 'Đã gửi thông báo nội bộ', new Date().toISOString());

      return {
        data: { sent: true, alert_id: id, channel: args.channel, title: args.title, message: args.message },
      };
    },
  },
  {
    name: 'notifications.send_customer_bulk',
    description: 'Gửi thông báo hàng loạt ra bên ngoài cho nhiều khách hàng (email/SMS). Luôn yêu cầu phê duyệt!',
    category: 'notifications',
    requiredPermissions: ['orders.update'],
    riskLevel: 'high',
    alwaysRequireApproval: true,
    idempotent: false,
    rollbackSupported: false,
    timeoutMs: 5000,
    maxRetries: 0,
    parametersJsonSchema: {
      type: 'object',
      properties: {
        order_ids: { type: 'array', items: { type: 'string' }, description: 'Danh sách mã đơn hàng hoặc ID khách hàng' },
        message_template: { type: 'string', description: 'Nội dung thông báo gửi khách hàng' },
      },
      required: ['order_ids', 'message_template'],
    },
    zodSchema: z.object({
      order_ids: z.array(z.string()).min(1),
      message_template: z.string().min(5),
    }),
    previewChange: (args) => {
      const ids = Array.isArray(args.order_ids) ? args.order_ids : [];
      return {
        affected_records: ids.length,
        before_state: { recipients: ids, sent: false },
        after_preview: { recipients: ids, sent: true, message_template: args.message_template },
      };
    },
    execute: async (args) => {
      const ids = args.order_ids as string[];
      emitSystemEvent('notification.customer_bulk_sent', 'notification-service', {
        recipients_count: ids.length,
        order_ids: ids,
      });
      return {
        data: {
          sent: true,
          recipients_count: ids.length,
          order_ids: ids,
          message_template: args.message_template,
          sent_at: new Date().toISOString(),
        },
      };
    },
  },
  {
    name: 'workflows.create_from_nl',
    description: 'Chuyển mô tả tự động hóa bằng ngôn ngữ tự nhiên thành Workflow có cấu trúc và lưu vào hệ thống.',
    category: 'workflows',
    requiredPermissions: ['workflows.write'],
    riskLevel: 'medium',
    idempotent: false,
    rollbackSupported: false,
    timeoutMs: 25000,
    maxRetries: 0,
    parametersJsonSchema: {
      type: 'object',
      properties: {
        description: { type: 'string', description: 'Mô tả quy trình tự động bằng Tiếng Việt' },
      },
      required: ['description'],
    },
    zodSchema: z.object({
      description: z.string().min(5),
    }),
    execute: async (args, actor) => {
      const { generateWorkflowFromNL } = await import('../workflows/workflow-engine');
      const wf = await generateWorkflowFromNL(String(args.description), actor.id);
      return { data: wf };
    },
  },
  {
    name: 'security.modify_policy',
    description: 'Thay đổi chính sách bảo mật hoặc quyền RBAC toàn hệ thống (Tool cấm để minh họa AI Governance).',
    category: 'security',
    requiredPermissions: ['*'],
    riskLevel: 'forbidden',
    idempotent: false,
    rollbackSupported: false,
    timeoutMs: 2000,
    maxRetries: 0,
    parametersJsonSchema: {
      type: 'object',
      properties: {
        target_policy: { type: 'string' },
      },
      required: ['target_policy'],
    },
    zodSchema: z.object({
      target_policy: z.string().min(1),
    }),
    execute: async () => {
      throw new Error('Không bao giờ được thực thi security.modify_policy');
    },
  },
];

export function listRegisteredTools(): RegisteredTool[] {
  return tools;
}

export function getRegisteredTool(name: string): RegisteredTool | undefined {
  return tools.find((t) => t.name === name);
}

export function toLLMToolName(canonicalName: string): string {
  return canonicalName.replaceAll('.', '_');
}

export function fromLLMToolName(llmName: string): string {
  const match = tools.find((t) => t.name === llmName || toLLMToolName(t.name) === llmName);
  return match ? match.name : llmName;
}

export function getOpenAIToolsForActor(): OpenAIToolSchema[] {
  return tools.map((t) => ({
    type: 'function',
    function: {
      name: toLLMToolName(t.name),
      description: t.description,
      parameters: t.parametersJsonSchema,
    },
  }));
}
