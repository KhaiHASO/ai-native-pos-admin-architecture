import { NextResponse } from 'next/server';
import { rollbackAuditLog } from '@/ai/audit/audit-service';

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const body = (await req.json().catch(() => ({}))) as { actor_id?: string };
    const result = rollbackAuditLog(id, body.actor_id || 'admin_01');
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Không thể hoàn tác';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
