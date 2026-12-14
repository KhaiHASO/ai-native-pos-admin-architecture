import { getDb } from '@/infrastructure/database/db';
import { ensureSeeded } from '@/infrastructure/database/seed';

export interface CustomerRecord {
  id: string;
  name: string;
  business_type: string;
  tier: 'VIP' | 'Enterprise' | 'SMB';
  phone: string;
  city: string;
  total_spent_vnd: number;
  orders_count: number;
  created_at: string;
}

export function listCustomers(tier?: string): CustomerRecord[] {
  ensureSeeded();
  const db = getDb();
  if (tier && tier !== 'all') {
    return db
      .prepare('SELECT * FROM customers WHERE tier = ? ORDER BY total_spent_vnd DESC')
      .all(tier) as unknown as CustomerRecord[];
  }
  return db.prepare('SELECT * FROM customers ORDER BY total_spent_vnd DESC').all() as unknown as CustomerRecord[];
}

export function getVipAnalysis() {
  ensureSeeded();
  const db = getDb();
  const byTier = db
    .prepare(
      `
      SELECT tier, COUNT(*) as customer_count, SUM(total_spent_vnd) as total_revenue, SUM(orders_count) as total_orders
      FROM customers
      GROUP BY tier
      ORDER BY total_revenue DESC
    `
    )
    .all() as Array<{ tier: string; customer_count: number; total_revenue: number; total_orders: number }>;

  const topCustomers = db
    .prepare('SELECT * FROM customers ORDER BY total_spent_vnd DESC LIMIT 5')
    .all() as unknown as CustomerRecord[];

  return { by_tier: byTier, top_customers: topCustomers };
}
