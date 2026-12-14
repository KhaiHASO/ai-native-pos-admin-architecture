import { getDb } from '@/infrastructure/database/db';
import { ensureSeeded } from '@/infrastructure/database/seed';
import { findOverdueOrders } from '../orders/service';
import { findLowStockProducts } from '../products/service';

export function getOverviewMetrics() {
  ensureSeeded();
  const db = getDb();

  const orderAgg = db
    .prepare(
      `
      SELECT
        COUNT(*) as total_orders,
        COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total_vnd ELSE 0 END), 0) as gross_revenue_vnd,
        COALESCE(SUM(CASE WHEN status = 'completed' THEN total_vnd ELSE 0 END), 0) as completed_revenue_vnd,
        COALESCE(SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END), 0) as cancelled_orders,
        COALESCE(SUM(CASE WHEN status IN ('pending', 'processing') THEN 1 ELSE 0 END), 0) as active_orders
      FROM orders
    `
    )
    .get() as {
    total_orders: number;
    gross_revenue_vnd: number;
    completed_revenue_vnd: number;
    cancelled_orders: number;
    active_orders: number;
  };

  const overdueOrders = findOverdueOrders(48);
  const lowStockProducts = findLowStockProducts();

  const taskStats = db
    .prepare(
      `
      SELECT
        COUNT(*) as total_tasks,
        COALESCE(SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END), 0) as completed_tasks
      FROM ai_tasks
    `
    )
    .get() as { total_tasks: number; completed_tasks: number };

  const pendingApprovals = db
    .prepare("SELECT COUNT(*) as cnt FROM ai_approvals WHERE status = 'pending'")
    .get() as { cnt: number };

  const openAlerts = db
    .prepare("SELECT COUNT(*) as cnt FROM ai_alerts WHERE status = 'open'")
    .get() as { cnt: number };

  const cancellationRate =
    orderAgg.total_orders > 0
      ? Number(((orderAgg.cancelled_orders / orderAgg.total_orders) * 100).toFixed(1))
      : 0;

  return {
    total_orders: orderAgg.total_orders,
    gross_revenue_vnd: orderAgg.gross_revenue_vnd,
    completed_revenue_vnd: orderAgg.completed_revenue_vnd,
    cancelled_orders: orderAgg.cancelled_orders,
    cancellation_rate_pct: cancellationRate,
    overdue_orders_count: overdueOrders.length,
    low_stock_count: lowStockProducts.length,
    pending_approvals_count: pendingApprovals.cnt,
    open_alerts_count: openAlerts.cnt,
    total_ai_tasks: taskStats.total_tasks,
    ai_success_rate_pct:
      taskStats.total_tasks > 0
        ? Math.round((taskStats.completed_tasks / taskStats.total_tasks) * 100)
        : 100,
  };
}

export function getRevenueSummary(days = 30) {
  ensureSeeded();
  const db = getDb();
  const cutoff = new Date(Date.now() - days * 86400 * 1000).toISOString();

  const byCategory = db
    .prepare(
      `
      SELECT p.category, SUM(oi.quantity) as units_sold, SUM(oi.quantity * oi.unit_price_vnd) as revenue_vnd
      FROM order_items oi
      JOIN products p ON oi.product_id = p.id
      JOIN orders o ON oi.order_id = o.id
      WHERE o.status != 'cancelled' AND o.created_at >= ?
      GROUP BY p.category
      ORDER BY revenue_vnd DESC
    `
    )
    .all(cutoff) as Array<{ category: string; units_sold: number; revenue_vnd: number }>;

  const topProducts = db
    .prepare(
      `
      SELECT p.id, p.sku, p.name, p.category, p.stock, SUM(oi.quantity) as units_sold, SUM(oi.quantity * oi.unit_price_vnd) as revenue_vnd
      FROM order_items oi
      JOIN products p ON oi.product_id = p.id
      JOIN orders o ON oi.order_id = o.id
      WHERE o.status != 'cancelled' AND o.created_at >= ?
      GROUP BY p.id
      ORDER BY revenue_vnd DESC
      LIMIT 5
    `
    )
    .all(cutoff) as Array<{
    id: string;
    sku: string;
    name: string;
    category: string;
    stock: number;
    units_sold: number;
    revenue_vnd: number;
  }>;

  const byStatus = db
    .prepare(
      `
      SELECT status, COUNT(*) as order_count, SUM(total_vnd) as total_vnd
      FROM orders
      WHERE created_at >= ?
      GROUP BY status
      ORDER BY order_count DESC
    `
    )
    .all(cutoff) as Array<{ status: string; order_count: number; total_vnd: number }>;

  return {
    period_days: days,
    overview: getOverviewMetrics(),
    by_category: byCategory,
    top_products: topProducts,
    by_status: byStatus,
  };
}
