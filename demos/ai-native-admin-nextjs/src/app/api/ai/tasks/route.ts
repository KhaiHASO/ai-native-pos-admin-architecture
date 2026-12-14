import { NextResponse } from 'next/server';
import { dispatchAITask, listAITasks } from '@/ai/orchestrator/orchestrator';
import type { InputSource, UIContextPayload } from '@/types/ai';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const limit = Number(searchParams.get('limit') || 30);
  return NextResponse.json({ tasks: listAITasks(limit) });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      prompt?: string;
      source?: InputSource;
      user_id?: string;
      context?: Partial<UIContextPayload>;
      execution_mode?: 'auto' | 'plan_only';
      document_meta?: { filename: string; mime_type?: string; size?: number };
    };

    if (!body.prompt || !body.prompt.trim()) {
      return NextResponse.json({ error: 'Thiếu nội dung yêu cầu (prompt).' }, { status: 400 });
    }

    const task = await dispatchAITask({
      prompt: body.prompt.trim(),
      source: body.source || 'admin_ui',
      user_id: body.user_id || 'admin_01',
      context: body.context,
      execution_mode: body.execution_mode || 'auto',
      document_meta: body.document_meta,
    });

    return NextResponse.json({ task });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Lỗi xử lý AI Task';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
