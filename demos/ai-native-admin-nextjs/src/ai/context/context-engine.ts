import type { NormalizedAIRequest, ResolvedContext } from '@/types/ai';
import { getAppSettings, resolveUserById } from '../settings/settings-service';
import { retrieveRelevantMemories } from '../memory/memory-service';
import { getProductById } from '@/modules/products/service';
import { getOrderById } from '@/modules/orders/service';
import { listCustomers } from '@/modules/customers/service';
import { getOverviewMetrics } from '@/modules/reports/service';

/**
 * AI Context Engine:
 * - Resolves real user & RBAC permissions from DB (never trusts client claims)
 * - Hydrates selected UI records (products/orders/customers)
 * - Pulls relevant Persistent Memories
 * - Attaches live operational snapshot
 */
export function buildResolvedContext(request: NormalizedAIRequest): ResolvedContext {
  const actor = resolveUserById(request.actor.user_id);
  const settings = getAppSettings();
  const memories = retrieveRelevantMemories(actor.id, request.input.content);
  const overview = getOverviewMetrics();

  const hydrated: unknown[] = [];
  for (const sel of request.context.selected_records || []) {
    if (sel.entity === 'product') {
      const p = getProductById(sel.id);
      if (p) hydrated.push({ entity: 'product', ...p });
    } else if (sel.entity === 'order') {
      const o = getOrderById(sel.id);
      if (o) hydrated.push({ entity: 'order', ...o });
    } else if (sel.entity === 'customer') {
      const c = listCustomers().find((item) => item.id === sel.id);
      if (c) hydrated.push({ entity: 'customer', ...c });
    }
  }

  return {
    actor,
    policy_mode: settings.policy_mode,
    model: settings.active_model,
    page: request.context.current_page || '/',
    active_filters: request.context.active_filters || {},
    hydrated_records: hydrated,
    relevant_memories: memories.map((m) => ({
      id: m.id,
      key: m.key,
      content: m.content,
      category: m.category,
    })),
    operational_snapshot: {
      total_products: 12,
      low_stock_count: overview.low_stock_count,
      total_orders: overview.total_orders,
      overdue_orders_count: overview.overdue_orders_count,
      pending_approvals_count: overview.pending_approvals_count,
    },
  };
}
