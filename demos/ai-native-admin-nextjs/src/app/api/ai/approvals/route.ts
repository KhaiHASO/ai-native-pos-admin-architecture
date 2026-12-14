import { NextResponse } from 'next/server';
import { listApprovals } from '@/ai/approvals/approval-service';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const status = searchParams.get('status') || 'all';
  return NextResponse.json({ approvals: listApprovals(status) });
}
