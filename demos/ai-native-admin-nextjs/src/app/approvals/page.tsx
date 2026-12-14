'use client';

import React, { useEffect, useState } from 'react';
import { Check, CheckSquare, X } from 'lucide-react';
import { useAIAdmin } from '@/components/layout/AIAdminProvider';
import type { ApprovalRecord } from '@/types/ai';

export default function ApprovalsCenterPage() {
  const { setPageContext, currentUserId, refreshTick, triggerRefresh } = useAIAdmin();
  const [approvals, setApprovals] = useState<ApprovalRecord[]>([]);
  const [editingArgs, setEditingArgs] = useState<Record<string, string>>({});

  useEffect(() => {
    setPageContext({ current_page: '/approvals', selected_records: [], active_filters: {} });
  }, [setPageContext]);

  useEffect(() => {
    fetch('/api/ai/approvals', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setApprovals(d.approvals || []))
      .catch(() => {});
  }, [refreshTick]);

  async function decide(id: string, decision: 'approve' | 'reject') {
    let parsedEdited: Record<string, unknown> | undefined;
    if (editingArgs[id]) {
      try {
        parsedEdited = JSON.parse(editingArgs[id]);
      } catch {
        alert('JSON tham số chỉnh sửa không hợp lệ');
        return;
      }
    }
    const res = await fetch(`/api/ai/approvals/${id}/decision`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        decision,
        decided_by: currentUserId,
        edited_args: parsedEdited,
      }),
    });
    if (res.ok) triggerRefresh();
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-lg font-bold text-slate-900">
          <CheckSquare className="h-5 w-5 text-indigo-600" />
          AI Approval Center (Human-in-the-Loop)
        </h1>
        <p className="text-xs text-slate-500">
          Tập trung các hành động AI có rủi ro cao hoặc đang bị chính sách giữ lại. Xem rõ Before vs After trước khi duyệt, có thể sửa tham số trước khi cho phép chạy.
        </p>
      </div>

      {approvals.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          Chưa có yêu cầu phê duyệt nào. Hãy thử yêu cầu AI &ldquo;Hủy đơn hàng POS-2026-1003&rdquo; hoặc &ldquo;Gửi thông báo cho khách hàng trễ đơn&rdquo;.
        </div>
      ) : (
        <div className="space-y-4">
          {approvals.map((apr) => (
            <div
              key={apr.id}
              className={`rounded-2xl border p-4 shadow-sm ${
                apr.status === 'pending'
                  ? 'border-amber-300 bg-amber-50/40'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono text-sm font-bold text-indigo-700">{apr.tool_name}</span>
                  <span className="ml-2 text-xs text-slate-500">
                    ({apr.id}) · Ảnh hưởng: <b>{apr.affected_records}</b> bản ghi · Actor: {apr.actor_id}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-800 uppercase">
                    Risk: {apr.risk_level}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                      apr.status === 'pending'
                        ? 'bg-amber-200 text-amber-900'
                        : apr.status === 'approved'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {apr.status}
                  </span>
                </div>
              </div>

              <p className="mt-2 text-xs text-slate-700">{apr.reason}</p>

              <div className="mt-3 grid gap-3 md:grid-cols-2 text-xs">
                <div>
                  <div className="mb-1 font-semibold text-slate-700">Dữ liệu TRƯỚC thay đổi (Before)</div>
                  <pre className="max-h-40 overflow-auto rounded-xl bg-slate-950 p-3 text-[11px] text-slate-300">
                    {JSON.stringify(apr.before_state, null, 2)}
                  </pre>
                </div>
                <div>
                  <div className="mb-1 font-semibold text-slate-700">Dự kiến SAU thay đổi (After Preview)</div>
                  <pre className="max-h-40 overflow-auto rounded-xl bg-slate-950 p-3 text-[11px] text-emerald-300">
                    {JSON.stringify(apr.after_preview, null, 2)}
                  </pre>
                </div>
              </div>

              {apr.status === 'pending' ? (
                <div className="mt-3 space-y-2 border-t border-amber-200/70 pt-3">
                  <div className="text-[11px] font-semibold text-slate-600">
                    Chỉnh sửa tham số JSON (tùy chọn trước khi duyệt):
                  </div>
                  <textarea
                    rows={2}
                    value={editingArgs[apr.id] ?? JSON.stringify(apr.arguments)}
                    onChange={(e) => setEditingArgs((prev) => ({ ...prev, [apr.id]: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white p-2 font-mono text-[11px]"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={() => void decide(apr.id, 'approve')}
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <Check className="h-4 w-4" /> Phê duyệt & Thực thi ngay
                    </button>
                    <button
                      onClick={() => void decide(apr.id, 'reject')}
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-300 bg-white px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      <X className="h-4 w-4" /> Từ chối
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-2 text-[11px] text-slate-500">
                  Quyết định bởi <b>{apr.decided_by}</b> lúc {apr.decided_at ? new Date(apr.decided_at).toLocaleString('vi-VN') : ''}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
