'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Info,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { StructuredOutputBlock } from '@/types/ai';
import { WorkflowGraph } from './WorkflowGraph';
import { MarkdownRenderer } from './MarkdownRenderer';
import { useAIAdmin } from '../layout/AIAdminProvider';

const CHART_COLORS = ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];

function formatCellValue(val: string | number | boolean | null, key: string): string {
  if (val === null || val === undefined) return '—';
  if (typeof val === 'number' && (key.includes('vnd') || key.includes('revenue') || key.includes('price') || key.includes('spent'))) {
    return `${val.toLocaleString('vi-VN')} đ`;
  }
  if (typeof val === 'number') return val.toLocaleString('vi-VN');
  return String(val);
}

export function OutputRenderer({
  blocks,
  compact = false,
}: {
  blocks: StructuredOutputBlock[];
  compact?: boolean;
}) {
  const { currentUserId, triggerRefresh, sendToCopilot } = useAIAdmin();
  const [approvalStatusMap, setApprovalStatusMap] = useState<
    Record<string, 'approved' | 'rejected' | 'loading' | undefined>
  >({});

  async function handleApprovalDecision(approvalId: string, decision: 'approve' | 'reject') {
    setApprovalStatusMap((prev) => ({ ...prev, [approvalId]: 'loading' }));
    try {
      const res = await fetch(`/api/ai/approvals/${approvalId}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision, decided_by: currentUserId }),
      });
      if (res.ok) {
        setApprovalStatusMap((prev) => ({
          ...prev,
          [approvalId]: decision === 'approve' ? 'approved' : 'rejected',
        }));
        triggerRefresh();
      } else {
        setApprovalStatusMap((prev) => {
          const copy = { ...prev };
          delete copy[approvalId];
          return copy;
        });
      }
    } catch {
      setApprovalStatusMap((prev) => {
        const copy = { ...prev };
        delete copy[approvalId];
        return copy;
      });
    }
  }

  return (
    <div className="space-y-3">
      {blocks.map((block, idx) => {
        if (block.type === 'text') {
          return <MarkdownRenderer key={idx} content={block.content} compact={compact} />;
        }

        if (block.type === 'kpi_grid') {
          return (
            <div key={idx} className="space-y-2">
              {block.title && <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">{block.title}</div>}
              <div className={`grid gap-2.5 ${compact ? 'grid-cols-2' : 'grid-cols-2 md:grid-cols-4'}`}>
                {block.items.map((item, i) => {
                  const toneCls =
                    item.tone === 'positive'
                      ? 'border-emerald-200 bg-emerald-50/70'
                      : item.tone === 'danger'
                        ? 'border-rose-200 bg-rose-50/70'
                        : item.tone === 'warning'
                          ? 'border-amber-200 bg-amber-50/70'
                          : 'border-slate-200 bg-white';
                  return (
                    <div key={i} className={`rounded-xl border p-3 ${toneCls}`}>
                      <div className="text-xs text-slate-500">{item.label}</div>
                      <div className="mt-1 text-lg font-bold text-slate-900">{item.value}</div>
                      {item.delta && <div className="mt-0.5 text-[11px] font-medium text-slate-600">{item.delta}</div>}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        }

        if (block.type === 'table') {
          return (
            <div key={idx} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-100 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
                {block.title}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-100 bg-slate-50/60 text-slate-500">
                    <tr>
                      {block.columns.map((col) => (
                        <th key={col.key} className="whitespace-nowrap px-3 py-2 font-semibold">
                          {col.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {block.rows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-slate-50/80">
                        {block.columns.map((col) => (
                          <td key={col.key} className="px-3 py-2 text-slate-700">
                            {formatCellValue(row[col.key] ?? null, col.key)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        }

        if (block.type === 'chart') {
          return (
            <div key={idx} className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="mb-3 text-xs font-semibold text-slate-700">{block.title}</div>
              <div className={compact ? 'h-52 w-full' : 'h-64 w-full'}>
                <ResponsiveContainer width="100%" height="100%">
                  {block.chart_type === 'pie' ? (
                    <PieChart>
                      <Pie
                        data={block.data}
                        dataKey={block.y_key}
                        nameKey={block.x_key}
                        cx="50%"
                        cy="50%"
                        outerRadius={compact ? 68 : 88}
                        label
                      >
                        {block.data.map((_, index) => (
                          <Cell key={index} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  ) : block.chart_type === 'line' ? (
                    <LineChart data={block.data}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey={block.x_key} tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Line type="monotone" dataKey={block.y_key} stroke="#4f46e5" strokeWidth={2.5} />
                    </LineChart>
                  ) : (
                    <BarChart data={block.data}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey={block.x_key} tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey={block.y_key} fill="#4f46e5" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>
            </div>
          );
        }

        if (block.type === 'plan') {
          return (
            <div key={idx} className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3">
              <div className="mb-2 text-xs font-semibold text-indigo-900">
                {block.title || 'Kế hoạch thực thi của AI Planner'}
              </div>
              <div className="space-y-1.5">
                {block.steps.map((s) => (
                  <div key={s.id} className="flex items-start gap-2 text-xs text-slate-700">
                    {s.status === 'done' ? (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    ) : s.status === 'awaiting_approval' ? (
                      <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                    ) : s.status === 'failed' ? (
                      <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
                    ) : (
                      <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    )}
                    <div>
                      <span className="font-medium">{s.title}</span>
                      {s.tool_hint && s.tool_hint !== 'none' && (
                        <span className="ml-1.5 rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-indigo-700 border border-indigo-100">
                          {s.tool_hint}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (block.type === 'approval') {
          const liveStatus: 'pending' | 'approved' | 'rejected' | 'loading' =
            approvalStatusMap[block.approval_id] ?? block.status;
          return (
            <div key={idx} className="rounded-xl border-2 border-amber-300 bg-amber-50/80 p-3.5 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                  <ShieldCheck className="h-4 w-4 text-amber-600" />
                  <span>Yêu cầu phê duyệt · {block.tool_name}</span>
                </div>
                <span className="rounded-full bg-amber-200 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-900">
                  Risk: {block.risk_level}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-slate-700">{block.message}</p>
              <p className="mt-1 text-[11px] text-amber-800">{block.reason}</p>
              <div className="mt-2 rounded-lg bg-white/90 p-2 font-mono text-[11px] text-slate-700 border border-amber-200/70">
                Args: {JSON.stringify(block.arguments)}
              </div>

              {liveStatus === 'pending' ? (
                <div className="mt-3 flex items-center gap-2">
                  <button
                    onClick={() => handleApprovalDecision(block.approval_id, 'approve')}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <Check className="h-3.5 w-3.5" /> Duyệt & Thực thi
                  </button>
                  <button
                    onClick={() => handleApprovalDecision(block.approval_id, 'reject')}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    <X className="h-3.5 w-3.5" /> Từ chối
                  </button>
                  <Link
                    href="/approvals"
                    className="ml-auto text-xs font-medium text-amber-800 underline hover:text-amber-950"
                  >
                    Xem diff tại Approval Center
                  </Link>
                </div>
              ) : liveStatus === 'loading' ? (
                <div className="mt-2 text-xs font-medium text-amber-800">Đang xử lý phê duyệt...</div>
              ) : (
                <div className="mt-2 inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-slate-800">
                  Trạng thái: {liveStatus === 'approved' ? '✅ Đã phê duyệt & thực thi' : '❌ Đã từ chối'}
                </div>
              )}
            </div>
          );
        }

        if (block.type === 'alert') {
          const cls =
            block.severity === 'critical'
              ? 'border-rose-300 bg-rose-50 text-rose-900'
              : block.severity === 'warning'
                ? 'border-amber-300 bg-amber-50 text-amber-900'
                : 'border-sky-300 bg-sky-50 text-sky-900';
          return (
            <div key={idx} className={`rounded-xl border p-3 ${cls}`}>
              <div className="flex items-center gap-2 text-xs font-bold">
                {block.severity === 'info' ? <Info className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
                <span>{block.title}</span>
              </div>
              <p className="mt-1 text-xs opacity-90">{block.message}</p>
              {block.recommended_action && (
                <p className="mt-1 text-[11px] font-medium opacity-85">Đề xuất: {block.recommended_action}</p>
              )}
            </div>
          );
        }

        if (block.type === 'navigation') {
          return (
            <Link
              key={idx}
              href={block.href}
              className="flex items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
            >
              <div>
                <div>{block.label}</div>
                {block.description && <div className="font-normal text-indigo-600">{block.description}</div>}
              </div>
              <ArrowRight className="h-4 w-4" />
            </Link>
          );
        }

        if (block.type === 'workflow') {
          return (
            <div key={idx} className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="text-xs font-bold text-slate-800">{block.name}</div>
              <div className="mb-2 text-[11px] text-slate-500">{block.description}</div>
              <WorkflowGraph nodes={block.nodes} />
            </div>
          );
        }

        if (block.type === 'report') {
          return (
            <div key={idx} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <FileText className="h-4 w-4 text-indigo-600" />
                <span>{block.title}</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-700">{block.summary}</p>
              {block.highlights.length > 0 && (
                <ul className="mt-2.5 space-y-1 border-t border-slate-100 pt-2 text-xs text-slate-600">
                  {block.highlights.map((h, i) => (
                    <li key={i}>• {h}</li>
                  ))}
                </ul>
              )}
            </div>
          );
        }

        if (block.type === 'action') {
          return (
            <button
              key={idx}
              onClick={() => {
                if (block.action_type === 'copilot_prompt' && typeof block.payload.prompt === 'string') {
                  void sendToCopilot(block.payload.prompt, { source: 'inline_ai' });
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              {block.label}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          );
        }

        if (block.type === 'file') {
          return (
            <button
              key={idx}
              onClick={() => {
                const blob = new Blob([block.content], { type: block.mime_type || 'text/plain' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = block.filename;
                a.click();
                URL.revokeObjectURL(url);
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-4 w-4 text-indigo-600" />
              <span>Tải {block.filename}</span>
            </button>
          );
        }

        return null;
      })}
    </div>
  );
}
