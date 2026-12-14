'use client';

import React, { useEffect, useState } from 'react';
import { Code2, Loader2, Sparkles } from 'lucide-react';
import { useAIAdmin } from '@/components/layout/AIAdminProvider';
import { OutputRenderer } from '@/components/generative-ui/OutputRenderer';
import type { StructuredOutputBlock } from '@/types/ai';

const PRESETS = [
  'Tạo dashboard thể hiện doanh thu, tỷ lệ hủy đơn và top 5 máy POS bán chạy nhất',
  'Dashboard cảnh báo vận hành: các đơn quá hạn > 48h và phân bổ trạng thái đơn hàng',
  'Tổng quan kho thiết bị POS tồn thấp cần nhập bổ sung kèm biểu đồ doanh thu theo danh mục',
];

export default function GenerativeDashboardPage() {
  const { setPageContext } = useAIAdmin();
  const [prompt, setPrompt] = useState(PRESETS[0]);
  const [loading, setLoading] = useState(false);
  const [showJson, setShowJson] = useState(false);
  const [result, setResult] = useState<{
    title: string;
    description: string;
    blocks: StructuredOutputBlock[];
    model: string;
    duration_ms: number;
  } | null>(null);

  useEffect(() => {
    setPageContext({ current_page: '/dashboard', selected_records: [], active_filters: {} });
  }, [setPageContext]);

  async function handleGenerate(text = prompt) {
    setLoading(true);
    try {
      const res = await fetch('/api/ai/dashboard/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: text }),
      });
      const data = await res.json();
      if (res.ok) setResult(data.dashboard);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void handleGenerate(PRESETS[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-lg font-bold text-slate-900">
          <Sparkles className="h-5 w-5 text-indigo-600" />
          Generative Dashboard (Schema-Driven UI)
        </h1>
        <p className="text-xs text-slate-500">
          Mô tả dashboard bằng Tiếng Việt — DeepSeek chọn dữ liệu thật & trả về cấu hình JSON Schema để Frontend render an toàn (không eval JS).
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleGenerate();
          }}
          className="flex gap-2"
        >
          <input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Mô tả dashboard bạn muốn tạo..."
            className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-xs outline-none focus:border-indigo-500"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            Sinh Dashboard
          </button>
        </form>

        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p}
              onClick={() => {
                setPrompt(p);
                void handleGenerate(p);
              }}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {result && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">{result.title}</h2>
              <p className="text-xs text-slate-500">
                Model: {result.model} · Thời gian: {result.duration_ms}ms
              </p>
            </div>
            <button
              onClick={() => setShowJson((s) => !s)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Code2 className="h-3.5 w-3.5" />
              {showJson ? 'Ẩn Schema JSON' : 'Xem Schema JSON'}
            </button>
          </div>

          {showJson && (
            <pre className="max-h-72 overflow-auto rounded-2xl bg-slate-950 p-4 text-[11px] text-emerald-300">
              {JSON.stringify(result.blocks, null, 2)}
            </pre>
          )}

          <OutputRenderer blocks={result.blocks} />
        </div>
      )}
    </div>
  );
}
