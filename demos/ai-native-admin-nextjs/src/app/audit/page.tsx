'use client';

import React, { useEffect, useState } from 'react';
import { RotateCcw, ShieldAlert } from 'lucide-react';
import { useAIAdmin } from '@/components/layout/AIAdminProvider';
import type { AuditLogRecord } from '@/types/ai';

export default function AuditAndRollbackPage() {
  const { setPageContext, currentUserId, refreshTick, triggerRefresh } = useAIAdmin();
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    setPageContext({ current_page: '/audit', selected_records: [], active_filters: {} });
  }, [setPageContext]);

  useEffect(() => {
    fetch('/api/ai/audit', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setLogs(d.logs || []))
      .catch(() => {});
  }, [refreshTick]);

  async function handleRollback(auditId: string) {
    const res = await fetch(`/api/ai/audit/${auditId}/rollback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actor_id: currentUserId }),
    });
    const d = await res.json();
    if (res.ok) {
      setMsg(`✅ Đã hoàn tác thành công Audit Log ${auditId}! Dữ liệu SQLite đã khôi phục trạng thái trước đó.`);
      triggerRefresh();
    } else {
      setMsg(`❌ ${d.error}`);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-lg font-bold text-slate-900">
          <ShieldAlert className="h-5 w-5 text-indigo-600" />
          AI Audit Log & Rollback Center
        </h1>
        <p className="text-xs text-slate-500">
          Every Action is Auditable: Mọi lời gọi tool, từ chối RBAC, chặn Prompt Injection, và thay đổi dữ liệu đều lưu Before/After và hỗ trợ Hoàn tác 1-click.
        </p>
      </div>

      {msg && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-semibold text-indigo-900">
          {msg}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Thời gian & Tool</th>
                <th className="px-4 py-3 font-semibold">Actor & Nguồn</th>
                <th className="px-4 py-3 font-semibold">Policy Decision</th>
                <th className="px-4 py-3 font-semibold">Before / After Snapshot</th>
                <th className="px-4 py-3 font-semibold text-right">Hoàn tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    Chưa có Audit Log nào. Hãy thực hiện vài thao tác AI hoặc test Prompt Injection.
                  </td>
                </tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-mono font-bold text-indigo-700">{l.tool_name}</div>
                      <div className="text-[11px] text-slate-400">
                        {l.id} · {new Date(l.created_at).toLocaleString('vi-VN')} · {l.duration_ms}ms
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-800">{l.actor_id}</div>
                      <div className="text-[11px] text-slate-500">{l.trigger_source}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          l.policy_decision.includes('denied') ||
                          l.policy_decision.includes('blocked') ||
                          l.policy_decision === 'kill_switch'
                            ? 'bg-rose-100 text-rose-800'
                            : l.policy_decision === 'require_approval'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {l.policy_decision}
                      </span>
                      {l.approved_by && (
                        <div className="mt-1 text-[10px] text-slate-500">Duyệt bởi: {l.approved_by}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 max-w-xs">
                      <pre className="max-h-24 overflow-auto rounded bg-slate-950 p-2 text-[10px] text-slate-300">
                        {JSON.stringify({ args: l.arguments, before: l.before_state, after: l.after_state })}
                      </pre>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {l.rollback_supported && !l.rolled_back ? (
                        <button
                          onClick={() => void handleRollback(l.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Hoàn tác
                        </button>
                      ) : l.rolled_back ? (
                        <span className="text-[11px] font-semibold text-slate-400">Đã hoàn tác</span>
                      ) : (
                        <span className="text-[11px] text-slate-300">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
