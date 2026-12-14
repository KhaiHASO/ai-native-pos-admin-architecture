import { NextResponse } from 'next/server';
import { getAppSettings, listDemoUsers, updateAppSettings } from '@/ai/settings/settings-service';
import type { AppSettings } from '@/types/ai';

export async function GET() {
  return NextResponse.json({
    settings: getAppSettings(),
    users: listDemoUsers(),
    has_live_api_key: Boolean(process.env.DEEPSEEK_API_KEY),
  });
}

export async function PATCH(req: Request) {
  const body = (await req.json()) as Partial<AppSettings>;
  const updated = updateAppSettings(body);
  return NextResponse.json({ settings: updated });
}
