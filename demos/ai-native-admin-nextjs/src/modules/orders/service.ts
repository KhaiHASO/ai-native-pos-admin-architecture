import { getDb } from '@/infrastructure/database/db';
import { ensureSeeded } from '@/infrastructure/database/seed';

export interface OrderRecord {
  id: string;
  order_code: string;
  customer_id: string;
  customer_name: string;
  customer_tier: string;
  customer_phone: string;
  status: string;
  total_vnd: number;
  payment_method: string;
  payment_status: string;
  shipping_address: string;
  note: string | null;
  created_at: string;
  due_at: string;
  updated_at: string;
  overdue_hours: number;
  items?: Array<{
    product_id: string;
    sku: string;
    product_name: string;
    quantity: number;
    unit_price_vnd: number;
  }>;
}

function attachOverdueHours(row: Omit<OrderRecord, 'overdue_hours'>): OrderRecord {
  const nowMs = Date.now();
  const createdMs = new Date(row.created_at).getTime();
  const ageHours = Math.round((nowMs - createdMs) / 3600000);
  const isActive = row.status === 'pending' || row.status === 'processing';
  return {
    ...row,
    overdue_hours: isActive ? Math.max(0, ageHours) : 0,
  };
}

export function listOrders(filters?: { status?: string; search?: string; limit?: number }): OrderRecord[] {
  ensureSeeded();
  const db = getDb();
  let query = `
    SELECT o.*, c.name as customer_name, c.tier as customer_tier, c.phone as customer_phone
    FROM orders o
    JOIN customers c ON o.customer_id = c.id
    WHERE 1=1
  `;
  const params: (string | number)[] = [];

  if (filters?.status && filters.status !== 'all') {
    query += ' AND o.status = ?';
    params.push(filters.status);
  }
  if (filters?.search) {
    query += ' AND (LOWER(o.order_code) LIKE ? OR LOWER(c.name) LIKE ? OR LOWER(o.note) LIKE ?)';
    const q = `%${filters.search.toLowerCase()}%`;
    params.push(q, q, q);
  }

  query += ' ORDER BY o.created_at DESC';
  if (filters?.limit) {
    query += ' LIMIT ?';
    params.push(filters.limit);
  }

  const rows = db.prepare(query).all(...params) as unknown as Array<Omit<OrderRecord, 'overdue_hours'>>;
  return rows.map(attachOverdueHours);
}

export function getOrderById(orderIdOrCode: string): OrderRecord | null {
  ensureSeeded();
  const db = getDb();
  const row = db
    .prepare(
      `
      SELECT o.*, c.name as customer_name, c.tier as customer_tier, c.phone as customer_phone
      FROM orders o
      JOIN customers c ON o.customer_id = c.id
      WHERE o.id = ? OR o.order_code = ?
    `
    )
    .get(orderIdOrCode, orderIdOrCode) as unknown as Omit<OrderRecord, 'overdue_hours'> | undefined;

  if (!row) return null;

  const items = db
    .prepare(
      `
      SELECT oi.product_id, p.sku, p.name as product_name, oi.quantity, oi.unit_price_vnd
      FROM order_items oi
      JOIN products p ON oi.product_id = p.id
      WHERE oi.order_id = ?
    `
    )
    .all(row.id) as unknown as OrderRecord['items'];

  return {
    ...attachOverdueHours(row),
    items,
  };
}

export function findOverdueOrders(overdueHours = 48): OrderRecord[] {
  ensureSeeded();
  const cutoffIso = new Date(Date.now() - overdueHours * 3600 * 1000).toISOString();
  const db = getDb();
  const rows = db
    .prepare(
      `
      SELECT o.*, c.name as customer_name, c.tier as customer_tier, c.phone as customer_phone
      FROM orders o
      JOIN customers c ON o.customer_id = c.id
      WHERE o.status IN ('pending', 'processing')
        AND o.created_at <= ?
      ORDER BY o.created_at ASC
    `
    )
    .all(cutoffIso) as unknown as Array<Omit<OrderRecord, 'overdue_hours'>>;

  return rows.map(attachOverdueHours);
}

export function updateOrderStatus(
  orderIdOrCode: string,
  newStatus: 'pending' | 'processing' | 'shipping' | 'completed' | 'cancelled',
  note?: string
): { before: OrderRecord; after: OrderRecord } {
  ensureSeeded();
  const db = getDb();
  const before = getOrderById(orderIdOrCode);
  if (!before) {
    throw new Error(`Không tìm thấy đơn hàng ${orderIdOrCode}`);
  }
  const now = new Date().toISOString();
  const updatedNote = note ? `${before.note ? before.note + ' | ' : ''}${note}` : before.note;

  db.prepare('UPDATE orders SET status = ?, note = ?, updated_at = ? WHERE id = ?').run(
    newStatus,
    updatedNote,
    now,
    before.id
  );
  const after = getOrderById(before.id)!;
  return { before, after };
}

export function cancelOrder(orderIdOrCode: string, reason: string): { before: OrderRecord; after: OrderRecord } {
  ensureSeeded();
  const db = getDb();
  const before = getOrderById(orderIdOrCode);
  if (!before) {
    throw new Error(`Không tìm thấy đơn hàng ${orderIdOrCode}`);
  }
  if (before.status === 'cancelled') {
    return { before, after: before };
  }

  const now = new Date().toISOString();
  const updatedNote = `${before.note ? before.note + ' | ' : ''}Đã hủy: ${reason}`;
  db.prepare("UPDATE orders SET status = 'cancelled', note = ?, updated_at = ? WHERE id = ?").run(
    updatedNote,
    now,
    before.id
  );

  // Restore inventory for cancelled order
  if (before.items) {
    for (const item of before.items) {
      db.prepare('UPDATE products SET stock = stock + ?, updated_at = ? WHERE id = ?').run(
        item.quantity,
        now,
        item.product_id
      );
    }
  }

  const after = getOrderById(before.id)!;
  return { before, after };
}
