import { z } from 'zod';
import type { StructuredOutputBlock } from '@/types/ai';
import { getRevenueSummary } from '@/modules/reports/service';
import { findOverdueOrders } from '@/modules/orders/service';
import { findLowStockProducts } from '@/modules/products/service';
import { callDeepSeek } from '../gateway/deepseek';

export const StructuredBlockSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('text'), content: z.string() }),
  z.object({
    type: z.literal('kpi_grid'),
    title: z.string().optional(),
    items: z.array(
      z.object({
        label: z.string(),
        value: z.union([z.string(), z.number()]),
        delta: z.string().optional(),
        tone: z.enum(['neutral', 'positive', 'warning', 'danger']).optional(),
      })
    ),
  }),
  z.object({
    type: z.literal('table'),
    title: z.string(),
    columns: z.array(z.object({ key: z.string(), label: z.string() })),
    rows: z.array(z.record(z.union([z.string(), z.number(), z.boolean(), z.null()]))),
  }),
  z.object({
    type: z.literal('chart'),
    title: z.string(),
    chart_type: z.enum(['bar', 'line', 'pie']),
    x_key: z.string(),
    y_key: z.string(),
    series_label: z.string().optional(),
    data: z.array(z.record(z.union([z.string(), z.number()]))),
  }),
  z.object({
    type: z.literal('alert'),
    severity: z.enum(['info', 'warning', 'critical']),
    title: z.string(),
    message: z.string(),
    recommended_action: z.string().optional(),
  }),
  z.object({
    type: z.literal('navigation'),
    label: z.string(),
    href: z.string(),
    description: z.string().optional(),
  }),
  z.object({
    type: z.literal('report'),
    title: z.string(),
    summary: z.string(),
    highlights: z.array(z.string()),
    generated_at: z.string(),
  }),
]);

export function sanitizeOutputBlocks(blocks: StructuredOutputBlock[]): StructuredOutputBlock[] {
  return blocks.filter((b) => {
    if (!b || typeof b !== 'object' || !('type' in b)) return false;
    return true;
  });
}

export async function generateDashboardFromPrompt(prompt: string): Promise<{
  title: string;
  description: string;
  blocks: StructuredOutputBlock[];
  model: string;
  duration_ms: number;
}> {
  const summary = getRevenueSummary(30);
  const overdue = findOverdueOrders(48);
  const lowStock = findLowStockProducts();

  const llm = await callDeepSeek({
    responseFormat: 'json_object',
    temperature: 0.2,
    messages: [
      {
        role: 'system',
        content: `Bạn là AI Generative Dashboard Builder cho POSMart Admin.
Dựa trên dữ liệu thực tế bên dưới và yêu cầu của người dùng, hãy chọn cách trình bày Dashboard phù hợp nhất (KPI, biểu đồ, bảng, cảnh báo).
Không tự bịa số liệu! Phải dùng đúng số liệu trong JSON được cung cấp.
Trả về JSON:
{
  "title": "Tiêu đề Dashboard",
  "description": "Mô tả ngắn",
  "include_kpis": true/false,
  "chart_focus": "by_category" | "top_products" | "by_status",
  "chart_type": "bar" | "pie" | "line",
  "table_focus": "top_products" | "overdue_orders" | "low_stock",
  "insight_summary": "Nhận xét chuyên sâu 2-3 câu bằng Tiếng Việt"
}`,
      },
      {
        role: 'user',
        content: `Yêu cầu người dùng: "${prompt}"\n\nDữ liệu thực tế:\n${JSON.stringify({
          overview: summary.overview,
          by_category: summary.by_category,
          top_products: summary.top_products,
          by_status: summary.by_status,
          overdue_count: overdue.length,
          low_stock_count: lowStock.length,
        })}`,
      },
    ],
  });

  let spec: {
    title?: string;
    description?: string;
    include_kpis?: boolean;
    chart_focus?: 'by_category' | 'top_products' | 'by_status';
    chart_type?: 'bar' | 'pie' | 'line';
    table_focus?: 'top_products' | 'overdue_orders' | 'low_stock';
    insight_summary?: string;
  } = {};

  try {
    spec = llm.mode === 'mock' ? {} : JSON.parse(llm.content);
  } catch {
    spec = {};
  }

  const blocks: StructuredOutputBlock[] = [];

  if (spec.insight_summary) {
    blocks.push({
      type: 'report',
      title: spec.title || 'Phân tích tổng hợp từ AI',
      summary: spec.insight_summary,
      highlights: [
        `Doanh thu 30 ngày: ${summary.overview.gross_revenue_vnd.toLocaleString('vi-VN')} đ`,
        `Tỷ lệ hủy đơn: ${summary.overview.cancellation_rate_pct}%`,
        `Đơn quá hạn >48h: ${overdue.length} đơn · Tồn kho thấp: ${lowStock.length} SKU`,
      ],
      generated_at: new Date().toISOString(),
    });
  }

  if (spec.include_kpis !== false) {
    blocks.push({
      type: 'kpi_grid',
      title: 'Chỉ số vận hành POSMart',
      items: [
        {
          label: 'Doanh thu ước tính',
          value: `${(summary.overview.gross_revenue_vnd / 1_000_000).toFixed(1)}M đ`,
          tone: 'positive',
        },
        {
          label: 'Tổng đơn hàng',
          value: summary.overview.total_orders,
          delta: `Tỷ lệ hủy ${summary.overview.cancellation_rate_pct}%`,
          tone: summary.overview.cancellation_rate_pct > 15 ? 'warning' : 'neutral',
        },
        {
          label: 'Đơn quá hạn >48h',
          value: overdue.length,
          tone: overdue.length > 0 ? 'danger' : 'positive',
        },
        {
          label: 'SKU dưới ngưỡng tồn',
          value: lowStock.length,
          tone: lowStock.length > 0 ? 'warning' : 'positive',
        },
      ],
    });
  }

  const chartFocus = spec.chart_focus || 'top_products';
  const chartType = spec.chart_type || 'bar';

  if (chartFocus === 'by_category') {
    blocks.push({
      type: 'chart',
      title: 'Doanh thu theo danh mục thiết bị POS (VNĐ)',
      chart_type: chartType,
      x_key: 'category',
      y_key: 'revenue_vnd',
      series_label: 'Doanh thu (VNĐ)',
      data: summary.by_category.map((c) => ({ category: c.category, revenue_vnd: c.revenue_vnd })),
    });
  } else if (chartFocus === 'by_status') {
    blocks.push({
      type: 'chart',
      title: 'Phân bổ đơn hàng theo trạng thái',
      chart_type: chartType === 'line' ? 'bar' : chartType,
      x_key: 'status',
      y_key: 'order_count',
      series_label: 'Số đơn',
      data: summary.by_status.map((s) => ({ status: s.status, order_count: s.order_count })),
    });
  } else {
    blocks.push({
      type: 'chart',
      title: 'Top 5 thiết bị POS doanh thu cao nhất',
      chart_type: chartType,
      x_key: 'name',
      y_key: 'revenue_vnd',
      series_label: 'Doanh thu (VNĐ)',
      data: summary.top_products.map((p) => ({
        name: p.name.length > 24 ? p.name.slice(0, 24) + '…' : p.name,
        revenue_vnd: p.revenue_vnd,
      })),
    });
  }

  const tableFocus = spec.table_focus || 'top_products';
  if (tableFocus === 'overdue_orders') {
    blocks.push({
      type: 'table',
      title: 'Danh sách đơn hàng quá hạn > 48 giờ',
      columns: [
        { key: 'order_code', label: 'Mã đơn' },
        { key: 'customer_name', label: 'Khách hàng' },
        { key: 'customer_tier', label: 'Hạng' },
        { key: 'overdue_hours', label: 'Trễ (giờ)' },
        { key: 'total_vnd', label: 'Giá trị (VNĐ)' },
      ],
      rows: overdue.map((o) => ({
        order_code: o.order_code,
        customer_name: o.customer_name,
        customer_tier: o.customer_tier,
        overdue_hours: o.overdue_hours,
        total_vnd: o.total_vnd,
      })),
    });
  } else if (tableFocus === 'low_stock') {
    blocks.push({
      type: 'table',
      title: 'Sản phẩm POS tồn kho thấp cần nhập',
      columns: [
        { key: 'sku', label: 'SKU' },
        { key: 'name', label: 'Tên thiết bị' },
        { key: 'stock', label: 'Tồn hiện tại' },
        { key: 'min_stock', label: 'Ngưỡng tối thiểu' },
        { key: 'suggested_restock', label: 'Đề xuất nhập' },
      ],
      rows: lowStock.map((p) => ({
        sku: p.sku,
        name: p.name,
        stock: p.stock,
        min_stock: p.min_stock,
        suggested_restock: p.suggested_restock,
      })),
    });
  } else {
    blocks.push({
      type: 'table',
      title: 'Chi tiết Top 5 máy POS bán chạy',
      columns: [
        { key: 'sku', label: 'SKU' },
        { key: 'name', label: 'Sản phẩm' },
        { key: 'units_sold', label: 'Số lượng bán' },
        { key: 'revenue_vnd', label: 'Doanh thu (VNĐ)' },
        { key: 'stock', label: 'Tồn kho' },
      ],
      rows: summary.top_products.map((p) => ({
        sku: p.sku,
        name: p.name,
        units_sold: p.units_sold,
        revenue_vnd: p.revenue_vnd,
        stock: p.stock,
      })),
    });
  }

  return {
    title: spec.title || `Dashboard: ${prompt}`,
    description: spec.description || 'Dashboard được AI sinh tự động theo Schema Component Registry.',
    blocks: sanitizeOutputBlocks(blocks),
    model: llm.model,
    duration_ms: llm.duration_ms,
  };
}
