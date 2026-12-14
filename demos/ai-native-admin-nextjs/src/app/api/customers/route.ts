import { NextResponse } from 'next/server';
import { getVipAnalysis, listCustomers } from '@/modules/customers/service';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const tier = searchParams.get('tier') || undefined;
  return NextResponse.json({
    customers: listCustomers(tier),
    analysis: getVipAnalysis(),
  });
}
