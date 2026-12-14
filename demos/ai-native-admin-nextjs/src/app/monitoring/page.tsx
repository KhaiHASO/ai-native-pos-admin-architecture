'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Radar, Zap } from 'lucide-react';
import { useAIAdmin } from '@/components/layout/AIAdminProvider';

const SIMULATED_EVENTS = [
  {
    label: 'Tồn kho Sunmi T2s xuống 2 máy',
    event_type: 'inventory.low_stock',
    payload: { product_id: 'P001', sku: 'POS-SUNMI-T2S', current_stock: 2, threshold: 8 },
  },
  {
    label: 'Đơn POS-2026-1001 quá hạn 86 giờ',
    event_type: 'order.overdue',
    payload: { order_code: 'POS-2026-1001', customer: 'Chuỗi Cà Phê Mộc', overdue_hours: 86, tier: 'VIP' },
  },
  {
    label: 'Doanh thu hôm nay giảm 38% bất thường',
    event_type: 'revenue.drop',
    payload: { date: '2026-12-14', drop_percent: 38, suspected_region: 'TP.HCM' },
  },
  {
    label: 'Đăng nhập bất thường từ IP lạ',
    event_type: 'login.suspicious',
    payload: { user_id: 'ops_01', ip: '185.220.101.4', country: 'Unknown', failed_attempts: 7 },
  },
  {
    label: 'Lỗi cổng thanh toán API tăng đột biến',
    event_type: 'api.error_spike',
    payload: { service: 'vnpay-pos-gateway', error_rate_pct: 14.5, window_minutes: 10 },
  },
];

export default function ProactiveMonitoringPage() {
  const { setPageContext, refreshTick, triggerRefresh } = useAIAdmin();
  const [events, setEvents] = useState<Array<{ id: string; event_type: string; source: string; payload: unknown; created_at: string }>>([]);
  const [alerts, setAlerts] = useState<Array<{ id: string; severity: string; title: string; analysis: string; recommended_action: string | null; status: string; created_at: string }>>([]);
  const [loadingType, setLoadingType] = useState<string | null>(null);

  useEffect(() => {
    setPageContext({ current_page: '/monitoring', selected_records: [], active_filters: {} });
  }, [setPageContext]);

  useEffect(() => {
    fetch('/api/ai/events', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        setEvents(d.events || []);
        setAlerts(d.alerts || []);
      })
      .catch(() => {});
  }, [refreshTick]);

  async function triggerEvent(ev: (typeof SIMULATED_EVENTS)[number]) {
    setLoadingType(ev.event_type);
    try {
      await fetch('/api/ai/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'trigger', event_type: ev.event_type, payload: ev.payload }),
      });
      triggerRefresh();
    } finally {
      setLoadingType(null);
    }
  }

  async function resolveAlert(alertId: string) {
    await fetch('/api/ai/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'resolve_alert', alert_id: alertId }),
    });
    triggerRefresh();
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-lg font-bold text-slate-900">
          <Radar className="h-5 w-5 text-indigo-600" />
          Proactive AI Monitoring (Event-Driven Automation)
        </h1>
        <p className="text-xs text-slate-500">
          Không đợi người dùng hỏi: khi Event Bus nhận sự kiện bất thường, Rule Engine + Monitoring Agent (DeepSeek) tự động phân tích nguyên nhân gốc và tạo cảnh báo.
        </p>
      </div>

      {/* Simulator Buttons */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-2.5 text-xs font-bold text-slate-800">
          Mô phỏng System Event (Bấm để phát sự kiện vào Event Bus):
        </div>
        <div className="flex flex-wrap gap-2">
          {SIMULATED_EVENTS.map((ev) => (
            <button
              key={ev.event_type}
              onClick={() => void triggerEvent(ev)}
              disabled={loadingType !== null}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50"
            >
              {loadingType === ev.event_type ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Zap className="h-3.5 w-3.5 text-indigo-600" />
              )}
              {ev.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Alerts */}
        <div className="lg:col-span-7 space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Cảnh báo AI chủ động ({alerts.length})</h2>
          {alerts.map((a) => (
            <div
              key={a.id}
              className={`rounded-2xl border p-4 shadow-sm ${
                a.status === 'resolved'
                  ? 'border-slate-200 bg-slate-50 opacity-75'
                  : a.severity === 'critical'
                    ? 'border-rose-300 bg-rose-50/70'
                    : 'border-amber-300 bg-amber-50/70'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="text-xs font-bold text-slate-900">{a.title}</div>
                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700 border">
                  {a.severity} · {a.status}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-slate-700">{a.analysis}</p>
              {a.recommended_action && (
                <p className="mt-1.5 text-[11px] font-semibold text-indigo-800">
                  Đề xuất: {a.recommended_action}
                </p>
              )}
              {a.status === 'open' && (
                <button
                  onClick={() => void resolveAlert(a.id)}
                  className="mt-2 inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 border border-slate-200 hover:bg-slate-100"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  Đánh dấu đã xử lý
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Raw Event Stream */}
        <div className="lg:col-span-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Event Bus Log ({events.length})</h2>
          <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
            {events.map((ev) => (
              <div key={ev.id} className="p-3 text-xs">
                <div className="flex items-center justify-between font-mono font-bold text-indigo-700">
                  <span>{ev.event_type}</span>
                  <span className="text-[10px] font-normal text-slate-400">
                    {new Date(ev.created_at).toLocaleTimeString('vi-VN')}
                  </span>
                </div>
                <pre className="mt-1 overflow-x-auto rounded bg-slate-950 p-2 text-[10px] text-slate-300">
                  {JSON.stringify(ev.payload)}
                </pre>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
