import { NextResponse } from 'next/server';
import { runWorkflow } from '@/ai/workflows/workflow-engine';

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const body = (await req.json().catch(() => ({}))) as {
      trigger_data?: Record<string, unknown>;
      user_id?: string;
    };
    const run = await runWorkflow(id, body.trigger_data || {}, body.user_id || 'admin_01');
    return NextResponse.json({ run });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Lỗi thực thi workflow';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
