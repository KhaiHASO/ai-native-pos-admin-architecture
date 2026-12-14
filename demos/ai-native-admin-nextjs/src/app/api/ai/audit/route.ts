import { NextResponse } from 'next/server';
import { listAuditLogs } from '@/ai/audit/audit-service';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const toolName = searchParams.get('tool_name') || undefined;
  const decision = searchParams.get('decision') || undefined;
  return NextResponse.json({ logs: listAuditLogs({ tool_name: toolName, decision }) });
}
