import { NextResponse } from 'next/server';
import { addKnowledgeDoc, hybridSearchKnowledge, listKnowledgeDocs } from '@/ai/knowledge/rag-service';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const query = searchParams.get('q') || '';
  return NextResponse.json({
    docs: listKnowledgeDocs(),
    search_hits: query ? hybridSearchKnowledge(query, 4) : [],
  });
}

export async function POST(req: Request) {
  const body = (await req.json()) as { title?: string; category?: string; content?: string };
  if (!body.title || !body.content) {
    return NextResponse.json({ error: 'Thiếu tiêu đề hoặc nội dung tài liệu.' }, { status: 400 });
  }
  const doc = addKnowledgeDoc(body.title.trim(), body.category?.trim() || 'Nghiệp vụ', body.content.trim());
  return NextResponse.json({ doc });
}
