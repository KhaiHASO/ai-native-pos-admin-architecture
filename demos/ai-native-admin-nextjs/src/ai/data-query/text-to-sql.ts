import { getDb } from '@/infrastructure/database/db';
import { ensureSeeded } from '@/infrastructure/database/seed';
import { callDeepSeek } from '../gateway/deepseek';

export interface TextToSQLResult {
  question: string;
  sql: string;
  explanation: string;
  suggested_chart: 'bar' | 'line' | 'pie' | 'table';
  x_key?: string;
  y_key?: string;
  columns: string[];
  rows: Array<Record<string, string | number | boolean | null>>;
  llm_meta: {
    model: string;
    duration_ms: number;
    mode: 'live_deepseek' | 'mock';
  };
}

const POS_SEMANTIC_LAYER = `
SQLite Schema (POSMart - Cửa hàng bán máy POS & thiết bị bán hàng):
1. products(id, sku, name, category, brand, price_vnd, cost_vnd, stock, min_stock, sold_30d, warranty_months, status)
2. customers(id, name, business_type, tier ['VIP'|'Enterprise'|'SMB'], phone, city, total_spent_vnd, orders_count, created_at)
3. orders(id, order_code, customer_id, status ['pending'|'processing'|'shipping'|'completed'|'cancelled'], total_vnd, payment_method, payment_status, shipping_address, note, created_at, due_at)
4. order_items(id, order_id, product_id, quantity, unit_price_vnd)

Business Metric Rules:
- Doanh thu thực tính trên đơn hàng không bị hủy: orders.status != 'cancelled'.
- Đơn hàng quá hạn > 48h: status IN ('pending','processing') AND datetime(created_at) <= datetime('now','-48 hours').
- Tồn kho thấp: products.stock <= products.min_stock.
- Lợi nhuận gộp ước tính mỗi sản phẩm = (price_vnd - cost_vnd) * quantity.
`;

const FORBIDDEN_SQL = /\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|REPLACE|PRAGMA|ATTACH|DETACH|VACUUM|REINDEX|TRIGGER)\b/i;

export function validateReadOnlySQL(rawSql: string): string {
  const cleaned = rawSql.trim().replace(/;+\s*$/, '');
  if (!cleaned) {
    throw new Error('Câu lệnh SQL rỗng.');
  }
  if (cleaned.includes(';')) {
    throw new Error('Chỉ cho phép thực thi đúng 1 câu lệnh SELECT duy nhất.');
  }
  if (!/^(SELECT|WITH)\b/i.test(cleaned)) {
    throw new Error('Text-to-SQL chỉ cho phép câu lệnh bắt đầu bằng SELECT hoặc WITH.');
  }
  if (FORBIDDEN_SQL.test(cleaned)) {
    throw new Error('Phát hiện từ khóa SQL bị cấm trong câu truy vấn chỉ đọc.');
  }
  if (!/\bLIMIT\s+\d+/i.test(cleaned)) {
    return `${cleaned} LIMIT 50`;
  }
  return cleaned;
}

export async function runTextToSQL(question: string): Promise<TextToSQLResult> {
  ensureSeeded();

  const llmResp = await callDeepSeek({
    responseFormat: 'json_object',
    temperature: 0.1,
    messages: [
      {
        role: 'system',
        content: `Bạn là AI Data Query (Text-to-SQL) chuyên nghiệp cho SQLite.
${POS_SEMANTIC_LAYER}
Hãy chuyển câu hỏi Tiếng Việt thành 1 câu lệnh SQLite SELECT chuẩn xác và an toàn.
Trả về JSON đúng định dạng:
{
  "sql": "SELECT ...",
  "explanation": "Giải thích ngắn bằng Tiếng Việt",
  "suggested_chart": "bar" | "line" | "pie" | "table",
  "x_key": "tên cột trục X (nếu có chart)",
  "y_key": "tên cột giá trị số trục Y (nếu có chart)"
}`,
      },
      {
        role: 'user',
        content: question,
      },
    ],
  });

  let parsed: {
    sql?: string;
    explanation?: string;
    suggested_chart?: 'bar' | 'line' | 'pie' | 'table';
    x_key?: string;
    y_key?: string;
  };

  if (llmResp.mode === 'mock') {
    parsed = {
      sql: `SELECT p.category, SUM(oi.quantity) AS so_luong_ban, SUM(oi.quantity * oi.unit_price_vnd) AS doanh_thu_vnd FROM order_items oi JOIN products p ON oi.product_id = p.id JOIN orders o ON oi.order_id = o.id WHERE o.status != 'cancelled' GROUP BY p.category ORDER BY doanh_thu_vnd DESC`,
      explanation: 'Thống kê doanh thu bán thiết bị POS theo từng danh mục sản phẩm (Mock fallback).',
      suggested_chart: 'bar',
      x_key: 'category',
      y_key: 'doanh_thu_vnd',
    };
  } else {
    parsed = JSON.parse(llmResp.content);
  }

  const safeSql = validateReadOnlySQL(parsed.sql || '');
  const db = getDb();
  const rows = db.prepare(safeSql).all() as Array<Record<string, string | number | boolean | null>>;
  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];

  return {
    question,
    sql: safeSql,
    explanation: parsed.explanation || 'Truy vấn dữ liệu POS thành công.',
    suggested_chart: parsed.suggested_chart || 'table',
    x_key: parsed.x_key || columns[0],
    y_key: parsed.y_key || columns[1],
    columns,
    rows,
    llm_meta: {
      model: llmResp.model,
      duration_ms: llmResp.duration_ms,
      mode: llmResp.mode,
    },
  };
}
