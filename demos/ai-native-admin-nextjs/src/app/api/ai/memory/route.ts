import { NextResponse } from 'next/server';
import { addMemory, deleteMemory, listMemories } from '@/ai/memory/memory-service';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const userId = searchParams.get('user_id') || undefined;
  return NextResponse.json({ memories: listMemories(userId) });
}

export async function POST(req: Request) {
  const body = (await req.json()) as { user_id?: string; key?: string; content?: string; category?: string };
  if (!body.key || !body.content) {
    return NextResponse.json({ error: 'Thiếu key hoặc nội dung memory.' }, { status: 400 });
  }
  const memory = addMemory(body.user_id || 'admin_01', body.key.trim(), body.content.trim(), body.category || 'preference');
  return NextResponse.json({ memory });
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'Thiếu id memory' }, { status: 400 });
  }
  deleteMemory(id);
  return NextResponse.json({ deleted: true });
}
