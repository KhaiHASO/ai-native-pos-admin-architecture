'use client';

import React, { useState } from 'react';
import { Code2, Cpu, Database, Layers, Shield, Sparkles, X } from 'lucide-react';
import { useAIAdmin } from '../layout/AIAdminProvider';

const TABS = [
  { id: 'input', label: '1. Input & Context', icon: Layers },
  { id: 'plan', label: '2. Planner & Agent', icon: Cpu },
  { id: 'tools', label: '3. Tool Calls & Policy', icon: Shield },
  { id: 'rag_sql', label: '4. RAG & Text-to-SQL', icon: Database },
  { id: 'output', label: '5. Generative UI JSON', icon: Sparkles },
  { id: 'code', label: '6. Source Map', icon: Code2 },
] as const;

export function XRayModal() {
  const { xrayTask, setXrayTask } = useAIAdmin();
  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]['id']>('input');

  if (!xrayTask) return null;
  const trace = xrayTask.trace;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-5 py-3.5 text-white">
          <div>
            <div className="flex items-center gap-2 text-sm font-bold">
              <Sparkles className="h-4 w-4 text-indigo-400" />
              <span>X-Ray Trace Inspector · {xrayTask.id}</span>
            </div>
            <div className="mt-0.5 text-xs text-slate-300">
              Agent: {xrayTask.agent_name} · Status: {xrayTask.status} · Thời gian:{' '}
              {trace?.total_duration_ms ?? 0} ms
            </div>
          </div>
          <button
            onClick={() => setXrayTask(null)}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-1 border-b border-slate-200 bg-slate-50 px-4 py-2">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  active ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 text-xs">
          {!trace ? (
            <div className="text-slate-500">Task này chưa có dữ liệu trace chi tiết.</div>
          ) : activeTab === 'input' ? (
            <div className="space-y-4">
              <div>
                <h4 className="mb-1.5 font-bold text-slate-800">Normalized AI Request (Mục 3 Đặc tả)</h4>
                <pre className="overflow-x-auto rounded-xl bg-slate-950 p-3.5 text-[11px] text-emerald-300">
                  {JSON.stringify(trace.normalized_request, null, 2)}
                </pre>
              </div>
              <div>
                <h4 className="mb-1.5 font-bold text-slate-800">
                  Resolved Context (Context Engine + Memory + Server-side RBAC)
                </h4>
                <pre className="overflow-x-auto rounded-xl bg-slate-950 p-3.5 text-[11px] text-sky-300">
                  {JSON.stringify(trace.resolved_context, null, 2)}
                </pre>
              </div>
            </div>
          ) : activeTab === 'plan' ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="font-bold text-slate-800">Prompt Injection Guard</div>
                <div className="mt-1 text-slate-600">
                  {trace.injection_check.flagged
                    ? `⚠️ Đã chặn: ${trace.injection_check.reason}`
                    : '✅ An toàn — Không phát hiện dấu hiệu Prompt Injection.'}
                </div>
              </div>
              <div>
                <h4 className="mb-2 font-bold text-slate-800">AI Planner Steps (Task Decomposition)</h4>
                <div className="space-y-2">
                  {trace.plan.map((s) => (
                    <div key={s.id} className="rounded-xl border border-slate-200 p-3">
                      <div className="flex items-center justify-between font-semibold text-slate-800">
                        <span>{s.title}</span>
                        <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px]">
                          {s.tool_hint || 'synthesis'} · risk={s.risk}
                        </span>
                      </div>
                      <p className="mt-1 text-slate-600">{s.reasoning}</p>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <h4 className="mb-2 font-bold text-slate-800">LLM Calls (DeepSeek Platform Metrics)</h4>
                <pre className="overflow-x-auto rounded-xl bg-slate-950 p-3.5 text-[11px] text-amber-300">
                  {JSON.stringify(trace.llm_calls, null, 2)}
                </pre>
              </div>
            </div>
          ) : activeTab === 'tools' ? (
            <div className="space-y-3">
              <h4 className="font-bold text-slate-800">
                Tool Gateway Executions ({trace.tool_calls.length} calls)
              </h4>
              {trace.tool_calls.length === 0 ? (
                <div className="text-slate-500">Không có tool nào được gọi trong task này.</div>
              ) : (
                trace.tool_calls.map((tc) => (
                  <div key={tc.call_id} className="rounded-xl border border-slate-200 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-sm font-bold text-indigo-700">{tc.tool_name}</span>
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold">
                          Policy: {tc.policy_decision}
                        </span>
                        <span className="rounded bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700">
                          {tc.status} · {tc.duration_ms}ms
                        </span>
                      </div>
                    </div>
                    <div className="mt-1 text-slate-600">{tc.policy_reason}</div>
                    <div className="mt-2 grid gap-2 md:grid-cols-2">
                      <pre className="overflow-x-auto rounded-lg bg-slate-950 p-2.5 text-[11px] text-slate-200">
                        Args: {JSON.stringify(tc.arguments, null, 2)}
                      </pre>
                      <pre className="max-h-48 overflow-auto rounded-lg bg-slate-950 p-2.5 text-[11px] text-emerald-300">
                        Result: {JSON.stringify(tc.result_preview ?? tc.error, null, 2)}
                      </pre>
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : activeTab === 'rag_sql' ? (
            <div className="space-y-4">
              <div>
                <h4 className="mb-1.5 font-bold text-slate-800">SQL Queries Executed (Text-to-SQL Guarded)</h4>
                {trace.sql_queries.length === 0 ? (
                  <div className="text-slate-500">Không chạy Text-to-SQL trong task này.</div>
                ) : (
                  trace.sql_queries.map((q, i) => (
                    <pre key={i} className="overflow-x-auto rounded-xl bg-slate-950 p-3.5 text-[11px] text-cyan-300">
                      {q}
                    </pre>
                  ))
                )}
              </div>
              <div>
                <h4 className="mb-1.5 font-bold text-slate-800">RAG Hybrid Search Citations</h4>
                {trace.rag_citations.length === 0 ? (
                  <div className="text-slate-500">Không truy vấn Knowledge Base trong task này.</div>
                ) : (
                  <div className="space-y-2">
                    {trace.rag_citations.map((c, i) => (
                      <div key={i} className="rounded-xl border border-slate-200 p-3">
                        <div className="flex justify-between font-bold text-slate-800">
                          <span>
                            [{c.doc_id}] {c.title}
                          </span>
                          <span className="text-indigo-600">
                            Hybrid: {c.score} (BM25={c.bm25_score}, Semantic={c.semantic_score})
                          </span>
                        </div>
                        <p className="mt-1 text-slate-600">{c.excerpt}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : activeTab === 'output' ? (
            <div>
              <h4 className="mb-1.5 font-bold text-slate-800">Structured Output Blocks (Generative UI)</h4>
              <pre className="overflow-x-auto rounded-xl bg-slate-950 p-3.5 text-[11px] text-purple-300">
                {JSON.stringify(trace.structured_outputs, null, 2)}
              </pre>
            </div>
          ) : (
            <div className="space-y-2">
              <h4 className="font-bold text-slate-800">Ánh xạ mã nguồn thực tế trong dự án</h4>
              {[
                ['AI Command Center & Orchestrator', 'src/ai/orchestrator/orchestrator.ts'],
                ['AI Context Engine', 'src/ai/context/context-engine.ts'],
                ['AI Planner', 'src/ai/planner/planner.ts'],
                ['AI Agent Runner', 'src/ai/agents/agent-runner.ts'],
                ['AI Tool Calling & Gateway', 'src/ai/tools/registry.ts & src/ai/tools/gateway.ts'],
                ['AI Governance (RBAC, Policy, Rollback)', 'src/ai/policies/policy-engine.ts & src/ai/audit/audit-service.ts'],
                ['AI Data Query (Text-to-SQL)', 'src/ai/data-query/text-to-sql.ts'],
                ['AI Knowledge (RAG Hybrid Search)', 'src/ai/knowledge/rag-service.ts'],
                ['AI Memory', 'src/ai/memory/memory-service.ts'],
                ['AI Generative UI', 'src/ai/generative-ui/schema-registry.ts & OutputRenderer.tsx'],
                ['AI Workflow Engine', 'src/ai/workflows/workflow-engine.ts'],
                ['Proactive AI Monitoring', 'src/ai/monitoring/proactive-monitor.ts'],
              ].map(([name, file]) => (
                <div key={name} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
                  <span className="font-semibold text-slate-800">{name}</span>
                  <code className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-indigo-700">{file}</code>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
