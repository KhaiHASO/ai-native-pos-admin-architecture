import { NextResponse } from 'next/server';
import { decideApproval } from '@/ai/approvals/approval-service';

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const body = (await req.json()) as {
      decision?: 'approve' | 'reject';
      decided_by?: string;
      edited_args?: Record<string, unknown>;
    };

    if (body.decision !== 'approve' && body.decision !== 'reject') {
      return NextResponse.json({ error: 'decision phải là approve hoặc reject' }, { status: 400 });
    }

    const result = await decideApproval(
      id,
      body.decision,
      body.decided_by || 'admin_01',
      body.edited_args
    );
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Lỗi xử lý phê duyệt';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
