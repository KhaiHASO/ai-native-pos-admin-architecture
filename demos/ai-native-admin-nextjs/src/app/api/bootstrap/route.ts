import { NextResponse } from 'next/server';
import { ensureSeeded, resetDatabase } from '@/infrastructure/database/seed';
import { getAppSettings, listDemoUsers } from '@/ai/settings/settings-service';
import { getOverviewMetrics } from '@/modules/reports/service';
import { ensureProactiveMonitorRegistered } from '@/ai/monitoring/proactive-monitor';

export async function GET() {
  ensureSeeded();
  ensureProactiveMonitorRegistered();
  return NextResponse.json({
    settings: getAppSettings(),
    users: listDemoUsers(),
    overview: getOverviewMetrics(),
    has_live_api_key: Boolean(process.env.DEEPSEEK_API_KEY),
  });
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { action?: string };
  if (body.action === 'reset') {
    resetDatabase();
    return NextResponse.json({
      reset: true,
      settings: getAppSettings(),
      overview: getOverviewMetrics(),
    });
  }
  return NextResponse.json({ error: 'Hành động không hợp lệ' }, { status: 400 });
}
