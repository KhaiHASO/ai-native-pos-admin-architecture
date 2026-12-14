import { NextResponse } from 'next/server';
import { listSystemEvents } from '@/infrastructure/events/event-bus';
import { listAIAlerts, resolveAIAlert, triggerSimulatedEvent } from '@/ai/monitoring/proactive-monitor';

export async function GET() {
  return NextResponse.json({
    events: listSystemEvents(25),
    alerts: listAIAlerts(25),
  });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      action?: 'trigger' | 'resolve_alert';
      event_type?: string;
      payload?: Record<string, unknown>;
      alert_id?: string;
    };

    if (body.action === 'resolve_alert' && body.alert_id) {
      resolveAIAlert(body.alert_id);
      return NextResponse.json({ resolved: true });
    }

    if (!body.event_type) {
      return NextResponse.json({ error: 'Thiếu event_type' }, { status: 400 });
    }

    const res = await triggerSimulatedEvent(body.event_type, body.payload || {});
    return NextResponse.json(res);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Lỗi mô phỏng sự kiện';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
