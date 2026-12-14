import { NextResponse } from 'next/server';
import { findOverdueOrders, listOrders } from '@/modules/orders/service';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const status = searchParams.get('status') || undefined;
  const search = searchParams.get('search') || undefined;
  const overdueOnly = searchParams.get('overdueOnly') === 'true';

  const orders = overdueOnly ? findOverdueOrders(48) : listOrders({ status, search });
  return NextResponse.json({ orders, overdue_count: findOverdueOrders(48).length });
}
