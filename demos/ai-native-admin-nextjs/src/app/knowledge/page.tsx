'use client';

import React, { useEffect, useState } from 'react';
import { BookOpen, Brain, Plus, Search, Trash2 } from 'lucide-react';
import { useAIAdmin } from '@/components/layout/AIAdminProvider';
import type { RAGCitation } from '@/types/ai';

export default function KnowledgeAndMemoryPage() {
  const { setPageContext, currentUserId, refreshTick, triggerRefresh } = useAIAdmin();
  const [docs, setDocs] = useState<Array<{ id: string; title: string; category: string; content: string }>>([]);
  const [memories, setMemories] = useState<Array<{ id: string; key: string; content: string; category: string }>>([]);
  const [query, setQuery] = useState('bảo hành máy POS Sunmi T2s và đổi trả 30 ngày');
  const [hits, setHits] = useState<RAGCitation[]>([]);
  const [newDoc, setNewDoc] = useState({ title: '', category: 'Nghiệp vụ', content: '' });
  const [newMem, setNewMem] = useState({ key: '', content: '', category: 'preference' });

  useEffect(() => {
    setPageContext({ current_page: '/knowledge', selected_records: [], active_filters: {} });
  }, [setPageContext]);

  async function runSearch(q = query) {
    const res = await fetch(`/api/ai/knowledge?q=${encodeURIComponent(q)}`, { cache: 'no-store' });
    const d = await res.json();
    setDocs(d.docs || []);
    setHits(d.search_hits || []);
  }

  useEffect(() => {
    void runSearch(query);
    fetch(`/api/ai/memory?user_id=${currentUserId}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setMemories(d.memories || []))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUserId, refreshTick]);

  async function handleAddDoc(e: React.FormEvent) {
    e.preventDefault();
    if (!newDoc.title || !newDoc.content) return;
    await fetch('/api/ai/knowledge', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newDoc),
    });
    setNewDoc({ title: '', category: 'Nghiệp vụ', content: '' });
    triggerRefresh();
  }

  async function handleAddMemory(e: React.FormEvent) {
    e.preventDefault();
    if (!newMem.key || !newMem.content) return;
    await fetch('/api/ai/memory', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...newMem, user_id: currentUserId }),
    });
    setNewMem({ key: '', content: '', category: 'preference' });
    triggerRefresh();
  }

  async function handleDeleteMem(id: string) {
    await fetch(`/api/ai/memory?id=${id}`, { method: 'DELETE' });
    triggerRefresh();
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-lg font-bold text-slate-900">
          <BookOpen className="h-5 w-5 text-indigo-600" />
          AI Knowledge Base (RAG Hybrid Search) & Persistent Memory
        </h1>
        <p className="text-xs text-slate-500">
          Module 9 & 10: Tìm kiếm tài liệu quy định POSMart kết hợp BM25 + Bigram Semantic Score, và quản lý trí nhớ dài hạn cho Agent.
        </p>
      </div>

      {/* Hybrid Search Tester */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
        <div className="text-xs font-bold text-slate-800">Thử nghiệm RAG Hybrid Search (BM25 + Semantic):</div>
        <div className="flex gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
            placeholder="Nhập câu hỏi chính sách POS..."
          />
          <button
            onClick={() => void runSearch(query)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <Search className="h-3.5 w-3.5" />
            Tìm kiếm
          </button>
        </div>

        {hits.length > 0 && (
          <div className="space-y-2">
            {hits.map((h, i) => (
              <div key={i} className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3 text-xs">
                <div className="flex flex-wrap justify-between gap-2 font-bold text-indigo-900">
                  <span>
                    [{h.doc_id}] {h.title} ({h.category})
                  </span>
                  <span className="font-mono text-[11px]">
                    Score: {h.score} (BM25={h.bm25_score} | Semantic={h.semantic_score})
                  </span>
                </div>
                <p className="mt-1 text-slate-700">{h.excerpt}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Knowledge Docs + Upload */}
        <div className="space-y-4">
          <form onSubmit={handleAddDoc} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2.5">
            <div className="text-xs font-bold text-slate-800">Nạp tài liệu mới vào Knowledge Base (Document Input)</div>
            <div className="grid grid-cols-3 gap-2">
              <input
                value={newDoc.title}
                onChange={(e) => setNewDoc({ ...newDoc, title: e.target.value })}
                placeholder="Tiêu đề tài liệu..."
                className="col-span-2 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
              <input
                value={newDoc.category}
                onChange={(e) => setNewDoc({ ...newDoc, category: e.target.value })}
                placeholder="Danh mục"
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
            </div>
            <textarea
              rows={3}
              value={newDoc.content}
              onChange={(e) => setNewDoc({ ...newDoc, content: e.target.value })}
              placeholder="Nội dung quy định / chính sách POS..."
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" /> Lưu tài liệu
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2">
            <div className="text-xs font-bold text-slate-800">Kho tài liệu hiện có ({docs.length})</div>
            {docs.map((d) => (
              <div key={d.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                <div className="font-bold text-slate-900">
                  {d.id} · {d.title}
                </div>
                <p className="mt-1 line-clamp-2 text-slate-600">{d.content}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Persistent Memory */}
        <div className="space-y-4">
          <form onSubmit={handleAddMemory} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <Brain className="h-4 w-4 text-indigo-600" />
              Thêm Persistent Memory (Tùy chọn & Quy tắc ghi nhớ cho AI)
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                value={newMem.key}
                onChange={(e) => setNewMem({ ...newMem, key: e.target.value })}
                placeholder="Key (vd: shipping_sla)"
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
              <select
                value={newMem.category}
                onChange={(e) => setNewMem({ ...newMem, category: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              >
                <option value="preference">preference</option>
                <option value="business_rule">business_rule</option>
                <option value="governance">governance</option>
              </select>
            </div>
            <textarea
              rows={2}
              value={newMem.content}
              onChange={(e) => setNewMem({ ...newMem, content: e.target.value })}
              placeholder="Nội dung AI cần luôn nhớ khi xử lý nhiệm vụ..."
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" /> Lưu Memory
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2">
            <div className="text-xs font-bold text-slate-800">Active Memories ({memories.length})</div>
            {memories.map((m) => (
              <div key={m.id} className="flex items-start justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                <div>
                  <div className="font-mono text-[11px] font-bold text-indigo-700">
                    {m.key} · [{m.category}]
                  </div>
                  <p className="mt-1 text-slate-700">{m.content}</p>
                </div>
                <button
                  onClick={() => void handleDeleteMem(m.id)}
                  className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
