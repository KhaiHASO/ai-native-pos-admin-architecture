import { NextResponse } from 'next/server';
import { cancelAITask } from '@/ai/orchestrator/orchestrator';

export async function POST(_req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const task = cancelAITask(id);
  if (!task) {
    return NextResponse.json({ error: 'Không tìm thấy task để hủy' }, { status: 404 });
  }
  return NextResponse.json({ task });
}
