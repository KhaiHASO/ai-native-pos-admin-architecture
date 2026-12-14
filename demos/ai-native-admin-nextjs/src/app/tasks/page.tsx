'use client';

import React, { useEffect, useState } from 'react';
import { Activity, Ban, Microscope, Radio } from 'lucide-react';
import { useAIAdmin } from '@/components/layout/AIAdminProvider';
import type { AITaskRecord } from '@/types/ai';

const STATUS_STYLE: Record<string, string> = {
  PENDING: 'bg-slate-100 text-slate-700',
  PLANNING: 'bg-sky-100 text-sky-800',
  AWAITING_APPROVAL: 'bg-amber-100 text-amber-800',
  RUNNING: 'bg-indigo-100 text-indigo-800',
  VERIFYING: 'bg-purple-100 text-purple-800',
  COMPLETED: 'bg-emerald-100 text-emerald-800',
  FAILED: 'bg-rose-100 text-rose-800',
  CANCELLED: 'bg-slate-200 text-slate-600',
};

export default function TasksActivityCenterPage() {
  const { setPageContext, setXrayTask, refreshTick, triggerRefresh } = useAIAdmin();
  const [tasks, setTasks] = useState<AITaskRecord[]>([]);
  const [sseLogs, setSseLogs] = useState<Array<{ type: string; timestamp: string; data: unknown }>>([]);
  const [watchingId, setWatchingId] = useState<string | null>(null);

  useEffect(() => {
    setPageContext({ current_page: '/tasks', selected_records: [], active_filters: {} });
  }, [setPageContext]);

  useEffect(() => {
    fetch('/api/ai/tasks?limit=30', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setTasks(d.tasks || []))
      .catch(() => {});
  }, [refreshTick]);

  function watchStream(taskId: string) {
    setWatchingId(taskId);
    setSseLogs([]);
    const es = new EventSource(`/api/ai/tasks/${taskId}/events`);
    es.onmessage = (evt) => {
      try {
        const parsed = JSON.parse(evt.data);
        setSseLogs((prev) => [...prev, parsed]);
      } catch {
        // ignore
      }
    };
    setTimeout(() => es.close(), 10000);
  }

  async function handleCancel(taskId: string) {
    await fetch(`/api/ai/tasks/${taskId}/cancel`, { method: 'POST' });
    triggerRefresh();
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-lg font-bold text-slate-900">
          <Activity className="h-5 w-5 text-indigo-600" />
          AI Activity Center (8-State Task Lifecycle & SSE)
        </h1>
        <p className="text-xs text-slate-500">
          Theo dõi toàn bộ nhiệm vụ AI, trạng thái vòng đời (PENDING → PLANNING → RUNNING → AWAITING_APPROVAL → COMPLETED) và SSE events.
        </p>
      </div>

      {watchingId && (
        <div className="rounded-2xl border border-indigo-200 bg-slate-950 p-4 text-xs text-emerald-300">
          <div className="mb-2 flex items-center justify-between font-bold text-white">
            <span className="flex items-center gap-1.5">
              <Radio className="h-4 w-4 text-emerald-400" />
              SSE Event Stream: {watchingId}
            </span>
            <button onClick={() => setWatchingId(null)} className="text-slate-400 hover:text-white">
              Đóng
            </button>
          </div>
          {sseLogs.length === 0 ? (
            <div className="text-slate-400">Đang lắng nghe sự kiện SSE...</div>
          ) : (
            <div className="space-y-1 font-mono text-[11px]">
              {sseLogs.map((l, i) => (
                <div key={i}>
                  [{new Date(l.timestamp).toLocaleTimeString()}] <b>{l.type}</b> → {JSON.stringify(l.data)}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-semibold">Task & Yêu cầu</th>
              <th className="px-4 py-3 font-semibold">Agent</th>
              <th className="px-4 py-3 font-semibold">Nguồn</th>
              <th className="px-4 py-3 font-semibold">Trạng thái</th>
              <th className="px-4 py-3 font-semibold text-right">Kiểm tra</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {tasks.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  Chưa có AI Task nào. Hãy dùng Copilot hoặc ⌘K để giao nhiệm vụ đầu tiên.
                </td>
              </tr>
            ) : (
              tasks.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 max-w-md">
                    <div className="font-semibold text-slate-900 line-clamp-2">{t.prompt}</div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      {t.id} · Actor: {t.actor_id} · {new Date(t.created_at).toLocaleString('vi-VN')}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-medium text-indigo-700">{t.agent_name}</td>
                  <td className="px-4 py-3 font-mono text-[11px] text-slate-600">{t.source}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${STATUS_STYLE[t.status] || ''}`}>
                      {t.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        onClick={() => setXrayTask(t)}
                        className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
                      >
                        <Microscope className="h-3.5 w-3.5" />
                        X-Ray
                      </button>
                      <button
                        onClick={() => watchStream(t.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                      >
                        SSE
                      </button>
                      {(t.status === 'RUNNING' || t.status === 'AWAITING_APPROVAL') && (
                        <button
                          onClick={() => void handleCancel(t.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2 py-1 text-[11px] text-rose-700 hover:bg-rose-50"
                        >
                          <Ban className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
