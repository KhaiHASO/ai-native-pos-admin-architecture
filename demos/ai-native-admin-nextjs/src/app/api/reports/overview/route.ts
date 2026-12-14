import { NextResponse } from 'next/server';
import { getRevenueSummary } from '@/modules/reports/service';
import { listAIAlerts } from '@/ai/monitoring/proactive-monitor';
import { listAITasks } from '@/ai/orchestrator/orchestrator';

export async function GET() {
  const summary = getRevenueSummary(30);
  const alerts = listAIAlerts(5);
  const recentTasks = listAITasks(6);
  return NextResponse.json({
    ...summary,
    alerts,
    recent_tasks: recentTasks,
  });
}
