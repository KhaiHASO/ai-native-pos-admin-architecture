import { NextResponse } from 'next/server';
import { generateDashboardFromPrompt } from '@/ai/generative-ui/schema-registry';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { prompt?: string };
    if (!body.prompt || !body.prompt.trim()) {
      return NextResponse.json({ error: 'Vui lòng mô tả dashboard muốn tạo.' }, { status: 400 });
    }
    const dashboard = await generateDashboardFromPrompt(body.prompt.trim());
    return NextResponse.json({ dashboard });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Lỗi tạo Generative Dashboard';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
