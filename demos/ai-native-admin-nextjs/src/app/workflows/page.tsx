'use client';

import React, { useEffect, useState } from 'react';
import { GitBranch, Loader2, Play, Sparkles } from 'lucide-react';
import { useAIAdmin } from '@/components/layout/AIAdminProvider';
import { WorkflowGraph } from '@/components/generative-ui/WorkflowGraph';
import type { WorkflowDefinition } from '@/types/ai';

interface WorkflowRun {
  id: string;
  workflow_id: string;
  status: string;
  logs: Array<{ node_id: string; label: string; type: string; status: string; output?: unknown }>;
  started_at: string;
  finished_at: string | null;
}

export default function WorkflowsPage() {
  const { setPageContext, currentUserId, refreshTick, triggerRefresh } = useAIAdmin();
  const [workflows, setWorkflows] = useState<WorkflowDefinition[]>([]);
  const [runs, setRuns] = useState<WorkflowRun[]>([]);
  const [nlPrompt, setNlPrompt] = useState(
    'Mỗi ngày lúc 8 giờ sáng, kiểm tra toàn bộ đơn hàng quá hạn > 48 giờ. Nếu có đơn trễ thì phân tích ưu tiên khách VIP và thông báo đội vận hành.'
  );
  const [creating, setCreating] = useState(false);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [selectedWfId, setSelectedWfId] = useState<string | null>(null);

  useEffect(() => {
    setPageContext({ current_page: '/workflows', selected_records: [], active_filters: {} });
  }, [setPageContext]);

  useEffect(() => {
    fetch('/api/ai/workflows', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        setWorkflows(d.workflows || []);
        setRuns(d.runs || []);
        if (!selectedWfId && d.workflows?.length > 0) {
          setSelectedWfId(d.workflows[0].id);
        }
      })
      .catch(() => {});
  }, [refreshTick, selectedWfId]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!nlPrompt.trim()) return;
    setCreating(true);
    try {
      const res = await fetch('/api/ai/workflows', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description: nlPrompt.trim(), user_id: currentUserId }),
      });
      if (res.ok) {
        const d = await res.json();
        setSelectedWfId(d.workflow.id);
        triggerRefresh();
      }
    } finally {
      setCreating(false);
    }
  }

  async function handleRun(wfId: string) {
    setRunningId(wfId);
    try {
      await fetch(`/api/ai/workflows/${wfId}/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: currentUserId, trigger_data: { manual: true } }),
      });
      triggerRefresh();
    } finally {
      setRunningId(null);
    }
  }

  const activeWf = workflows.find((w) => w.id === selectedWfId) ?? workflows[0];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-lg font-bold text-slate-900">
          <GitBranch className="h-5 w-5 text-indigo-600" />
          AI Workflow Builder & Engine
        </h1>
        <p className="text-xs text-slate-500">
          Mô tả quy trình bằng ngôn ngữ tự nhiên — AI chuyển thành sơ đồ node có điều kiện rule engine + chạy thực tế mà không cần gọi LLM ở các bước rẽ nhánh đơn giản.
        </p>
      </div>

      {/* NL Workflow Creator */}
      <form onSubmit={handleCreate} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2.5">
        <label className="block text-xs font-bold text-slate-700">
          Tạo Workflow mới từ ngôn ngữ tự nhiên:
        </label>
        <div className="flex gap-2">
          <input
            value={nlPrompt}
            onChange={(e) => setNlPrompt(e.target.value)}
            className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-xs outline-none focus:border-indigo-500"
          />
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            Tạo Workflow
          </button>
        </div>
      </form>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left List */}
        <div className="lg:col-span-5 space-y-2.5">
          {workflows.map((wf) => (
            <div
              key={wf.id}
              onClick={() => setSelectedWfId(wf.id)}
              className={`cursor-pointer rounded-2xl border p-3.5 transition ${
                activeWf?.id === wf.id
                  ? 'border-indigo-500 bg-indigo-50/50 shadow-sm'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-900">{wf.name}</div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    {wf.id} · Trigger: <span className="font-semibold">{wf.trigger_type}</span>
                  </div>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleRun(wf.id);
                  }}
                  disabled={runningId === wf.id}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                >
                  {runningId === wf.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
                  Chạy ngay
                </button>
              </div>
              <p className="mt-1.5 text-xs text-slate-600">{wf.description}</p>
            </div>
          ))}
        </div>

        {/* Right Graph + Run Logs */}
        <div className="lg:col-span-7 space-y-4">
          {activeWf && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="mb-2 text-xs font-bold text-slate-800">
                Sơ đồ thực thi: {activeWf.name}
              </div>
              <WorkflowGraph nodes={activeWf.nodes} />
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-2 text-xs font-bold text-slate-800">Lịch sử chạy Workflow gần đây</div>
            {runs.length === 0 ? (
              <div className="text-xs text-slate-500">Chưa có lượt chạy nào. Hãy bấm &ldquo;Chạy ngay&rdquo; một quy trình!</div>
            ) : (
              <div className="space-y-3 max-h-80 overflow-y-auto">
                {runs.slice(0, 6).map((r) => (
                  <div key={r.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                    <div className="flex justify-between font-bold text-slate-800">
                      <span>
                        {r.id} · {r.workflow_id}
                      </span>
                      <span className="text-emerald-700">{r.status}</span>
                    </div>
                    <div className="mt-2 space-y-1 font-mono text-[11px] text-slate-600">
                      {r.logs.map((l, idx) => (
                        <div key={idx}>
                          • [{l.type}] {l.label} → <b>{l.status}</b>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
