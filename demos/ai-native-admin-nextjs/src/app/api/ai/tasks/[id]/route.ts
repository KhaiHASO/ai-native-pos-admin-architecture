import { NextResponse } from 'next/server';
import { readTask } from '@/ai/agents/agent-runner';

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const task = readTask(id);
  if (!task) {
    return NextResponse.json({ error: 'Không tìm thấy AI Task' }, { status: 404 });
  }
  return NextResponse.json({ task });
}
