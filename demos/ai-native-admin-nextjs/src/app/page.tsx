'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FlaskConical,
  Radar,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useAIAdmin } from '@/components/layout/AIAdminProvider';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

interface OverviewResponse {
  overview: {
    total_orders: number;
    gross_revenue_vnd: number;
    cancellation_rate_pct: number;
    overdue_orders_count: number;
    low_stock_count: number;
    pending_approvals_count: number;
    open_alerts_count: number;
    total_ai_tasks: number;
    ai_success_rate_pct: number;
  };
  by_category: Array<{ category: string; units_sold: number; revenue_vnd: number }>;
  alerts: Array<{
    id: string;
    severity: string;
    title: string;
    analysis: string;
    recommended_action: string | null;
  }>;
  recent_tasks: Array<{
    id: string;
    agent_name: string;
    prompt: string;
    status: string;
    created_at: string;
  }>;
}

export default function HomeOverviewPage() {
  const { setPageContext, sendToCopilot, refreshTick } = useAIAdmin();
  const [data, setData] = useState<OverviewResponse | null>(null);

  useEffect(() => {
    setPageContext({ current_page: '/', selected_records: [], active_filters: {} });
  }, [setPageContext]);

  useEffect(() => {
    fetch('/api/reports/overview', { cache: 'no-store' })
      .then((r) => r.json())
      .then(setData)
      .catch(() => {});
  }, [refreshTick]);

  const ov = data?.overview;

  return (
    <div className="space-y-5">
      {/* Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-indigo-600 via-indigo-700 to-slate-900 p-5 text-white shadow-md">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold">
            <Sparkles className="h-3.5 w-3.5" />
            AI-Native POS Sales Admin Demo (POSMart)
          </div>
          <h1 className="mt-2 text-xl font-bold">Tổng quan vận hành & Điều phối AI</h1>
          <p className="mt-1 text-xs text-indigo-100 max-w-2xl">
            Hệ thống mẫu bán máy POS Sunmi/iMin, máy in bill, máy quét mã vạch — minh họa đầy đủ 12 module AI-Native và 7 phương thức tương tác với API DeepSeek thật.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() =>
              void sendToCopilot('Kiểm tra tình hình đơn hàng quá hạn > 48h và thiết bị POS sắp hết hàng hôm nay')
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-indigo-700 shadow hover:bg-indigo-50"
          >
            <Sparkles className="h-4 w-4" />
            AI Kiểm tra toàn diện
          </button>
          <Link
            href="/lab"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/30 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20"
          >
            <FlaskConical className="h-4 w-4" />
            Mở Learning Lab (12 Modules)
          </Link>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Doanh thu POS (30 ngày)</span>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {ov ? `${(ov.gross_revenue_vnd / 1_000_000).toFixed(1)}M đ` : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Tổng {ov?.total_orders ?? 0} đơn · Tỷ lệ hủy {ov?.cancellation_rate_pct ?? 0}%
          </div>
        </div>

        <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-rose-700 font-medium">
            <span>Đơn quá hạn &gt; 48h</span>
            <AlertTriangle className="h-4 w-4 text-rose-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-rose-900">{ov?.overdue_orders_count ?? 0}</div>
          <button
            onClick={() =>
              void sendToCopilot('Kiểm tra các đơn hàng quá hạn > 48 giờ và đề xuất phương án xử lý ưu tiên khách VIP')
            }
            className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-rose-700 hover:underline"
          >
            AI chuẩn bị phương án <ArrowRight className="h-3 w-3" />
          </button>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-amber-800 font-medium">
            <span>SKU POS tồn kho thấp</span>
            <Radar className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-900">{ov?.low_stock_count ?? 0}</div>
          <button
            onClick={() =>
              void sendToCopilot('Tìm các thiết bị POS tồn kho thấp và tạo bản nháp phiếu nhập hàng')
            }
            className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-amber-800 hover:underline"
          >
            Tạo nháp phiếu nhập <ArrowRight className="h-3 w-3" />
          </button>
        </div>

        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-indigo-800 font-medium">
            <span>Chờ phê duyệt (Approval)</span>
            <ShieldCheck className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-indigo-900">{ov?.pending_approvals_count ?? 0}</div>
          <Link href="/approvals" className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline">
            Mở Approval Center <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </div>

      {/* Proactive AI Insights + Category Revenue Chart */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Proactive AI Insights (Tự động phát hiện)</h2>
            <Link href="/monitoring" className="text-xs font-semibold text-indigo-600 hover:underline">
              Mô phỏng sự kiện →
            </Link>
          </div>
          <div className="space-y-3">
            {(data?.alerts || []).map((a) => (
              <div
                key={a.id}
                className={`rounded-xl border p-3.5 ${
                  a.severity === 'critical'
                    ? 'border-rose-200 bg-rose-50/70'
                    : 'border-amber-200 bg-amber-50/70'
                }`}
              >
                <div className="text-xs font-bold text-slate-900">{a.title}</div>
                <p className="mt-1 text-xs text-slate-700">{a.analysis}</p>
                {a.recommended_action && (
                  <p className="mt-1.5 text-[11px] font-semibold text-indigo-800">
                    Đề xuất: {a.recommended_action}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Doanh thu theo danh mục thiết bị POS</h2>
            <Link href="/dashboard" className="text-xs font-semibold text-indigo-600 hover:underline">
              Generative Dashboard →
            </Link>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.by_category || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="revenue_vnd" fill="#4f46e5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recent AI Tasks */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Tác vụ AI gần đây</h2>
          <Link href="/tasks" className="text-xs font-semibold text-indigo-600 hover:underline">
            Xem AI Activity Center →
          </Link>
        </div>
        {!data?.recent_tasks || data.recent_tasks.length === 0 ? (
          <div className="flex items-center gap-2 text-xs text-slate-500 py-3">
            <CheckCircle2 className="h-4 w-4 text-slate-400" />
            Chưa có tác vụ nào được chạy. Hãy thử hỏi AI Copilot bên phải hoặc nhấn ⌘K!
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {data.recent_tasks.map((t) => (
              <div key={t.id} className="flex items-center justify-between py-2.5 text-xs">
                <div className="min-w-0 pr-4">
                  <div className="font-semibold text-slate-800 truncate">{t.prompt}</div>
                  <div className="text-[11px] text-slate-500">
                    {t.id} · {t.agent_name}
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                  {t.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
