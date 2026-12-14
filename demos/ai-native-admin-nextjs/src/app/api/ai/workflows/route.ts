import { NextResponse } from 'next/server';
import {
  generateWorkflowFromNL,
  listWorkflowRuns,
  listWorkflows,
} from '@/ai/workflows/workflow-engine';
import { listScheduledJobs } from '@/infrastructure/scheduler/scheduler';

export async function GET() {
  return NextResponse.json({
    workflows: listWorkflows(),
    runs: listWorkflowRuns(),
    schedules: listScheduledJobs(),
  });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { description?: string; user_id?: string };
    if (!body.description || body.description.trim().length < 5) {
      return NextResponse.json({ error: 'Vui lòng mô tả quy trình cần tạo.' }, { status: 400 });
    }
    const workflow = await generateWorkflowFromNL(body.description.trim(), body.user_id || 'admin_01');
    return NextResponse.json({ workflow });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Lỗi tạo workflow';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
