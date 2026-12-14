'use client';

import React, { useRef, useState } from 'react';
import {
  Bot,
  Eraser,
  FileUp,
  Loader2,
  Microscope,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { useAIAdmin } from './AIAdminProvider';
import { OutputRenderer } from '../generative-ui/OutputRenderer';

const STARTER_PROMPTS = [
  'Kiểm tra các đơn hàng quá hạn > 48 giờ và gửi thông báo cho khách hàng',
  'Top 5 máy POS bán chạy nhất và tồn kho thấp cần nhập',
  'Chính sách bảo hành máy POS Sunmi & iMin thế nào?',
  'Phân tích doanh thu theo hạng khách hàng bằng SQL',
];

export function CopilotDrawer() {
  const {
    copilotOpen,
    setCopilotOpen,
    copilotMessages,
    copilotLoading,
    sendToCopilot,
    importCatalogFileToCopilot,
    clearCopilot,
    pageContext,
    currentUser,
    setXrayTask,
  } = useAIAdmin();

  const [input, setInput] = useState('');
  const [executionMode, setExecutionMode] = useState<'auto' | 'plan_only'>('auto');
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!copilotOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || copilotLoading) return;
    const text = input.trim();
    setInput('');
    await sendToCopilot(text, { execution_mode: executionMode });
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (
      lower.endsWith('.docx') ||
      lower.endsWith('.pdf') ||
      lower.endsWith('.xlsx') ||
      lower.endsWith('.xls') ||
      lower.endsWith('.csv')
    ) {
      await importCatalogFileToCopilot(file);
    } else {
      const text = await file.text();
      const prompt = `Phân tích tài liệu đính kèm "${file.name}" và tóm tắt các điểm quan trọng liên quan vận hành POSMart:\n\n${text.slice(0, 3500)}`;
      await sendToCopilot(prompt, {
        source: 'document',
        document_meta: { filename: file.name, mime_type: file.type, size: file.size },
      });
    }
    e.target.value = '';
  }

  return (
    <aside className="flex h-full w-full flex-col border-l border-slate-200 bg-white lg:w-[460px] shrink-0">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <Bot className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900">AI Contextual Copilot</div>
            <div className="text-[11px] text-slate-500">Live DeepSeek · Tool Gateway</div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={clearCopilot}
            title="Xóa hội thoại"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <Eraser className="h-4 w-4" />
          </button>
          <button
            onClick={() => setCopilotOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Live Context Banner */}
      <div className="border-b border-slate-100 bg-indigo-50/70 px-4 py-2 text-[11px] text-indigo-900">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-semibold">Context:</span>
          <span className="rounded bg-white px-1.5 py-0.5 font-mono border border-indigo-200">
            {pageContext.current_page}
          </span>
          <span className="rounded bg-white px-1.5 py-0.5 border border-indigo-200">
            Đã chọn: <b>{pageContext.selected_records.length}</b> bản ghi
          </span>
          {currentUser && (
            <span className="rounded bg-white px-1.5 py-0.5 border border-indigo-200">
              Role: <b>{currentUser.role}</b>
            </span>
          )}
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/50">
        {copilotMessages.length === 0 ? (
          <div className="space-y-3">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs text-slate-600">
              <div className="flex items-center gap-1.5 font-bold text-slate-800 mb-1">
                <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                Xin chào! Tôi hiểu trang bạn đang mở và các dòng bạn chọn.
              </div>
              Hãy thử chọn vài sản phẩm/đơn hàng bên trái rồi hỏi, hoặc bấm một câu mẫu bên dưới:
            </div>
            <div className="space-y-1.5">
              {STARTER_PROMPTS.map((p) => (
                <button
                  key={p}
                  onClick={() => void sendToCopilot(p, { execution_mode: executionMode })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-xs font-medium text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/50"
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        ) : (
          copilotMessages.map((msg) => (
            <div key={msg.id} className={msg.role === 'user' ? 'flex justify-end' : 'space-y-2'}>
              {msg.role === 'user' ? (
                <div className="max-w-[88%] rounded-2xl rounded-br-sm bg-indigo-600 px-3.5 py-2.5 text-xs text-white shadow-sm">
                  {msg.content}
                </div>
              ) : (
                <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm space-y-3">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="truncate text-[11px] font-bold text-indigo-700">
                        {msg.task ? msg.task.agent_name : 'AI Assistant'}
                      </span>
                      {msg.task && (
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            msg.task.status === 'COMPLETED'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : msg.task.status === 'AWAITING_APPROVAL'
                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                : msg.task.status === 'FAILED'
                                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                  : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {msg.task.status}
                        </span>
                      )}
                      {msg.task?.trace?.total_duration_ms !== undefined && (
                        <span className="hidden sm:inline shrink-0 font-mono text-[10px] text-slate-400">
                          {(msg.task.trace.total_duration_ms / 1000).toFixed(1)}s
                        </span>
                      )}
                    </div>
                    {msg.task && (
                      <button
                        onClick={() => setXrayTask(msg.task!)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-800"
                      >
                        <Microscope className="h-3 w-3" />
                        X-Ray Trace
                      </button>
                    )}
                  </div>
                  {msg.task ? (
                    <OutputRenderer blocks={msg.task.outputs} compact />
                  ) : (
                    <div className="text-xs text-rose-600">{msg.content}</div>
                  )}
                </div>
              )}
            </div>
          ))
        )}

        {copilotLoading && (
          <div className="flex items-center gap-2 rounded-xl border border-indigo-100 bg-white p-3 text-xs text-indigo-700">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>AI Orchestrator đang lập kế hoạch & gọi Tool Gateway...</span>
          </div>
        )}
      </div>

      {/* Input */}
      <form onSubmit={handleSubmit} className="border-t border-slate-200 bg-white p-3 space-y-2">
        <div className="flex items-center justify-between text-[11px] text-slate-500">
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={executionMode === 'plan_only'}
                onChange={(e) => setExecutionMode(e.target.checked ? 'plan_only' : 'auto')}
                className="rounded border-slate-300"
              />
              <span>Chỉ lập kế hoạch (Plan only)</span>
            </label>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".docx,.pdf,.xlsx,.xls,.csv,.txt,.md,.json"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium text-indigo-600 hover:bg-indigo-50"
          >
            <FileUp className="h-3.5 w-3.5" />
            Đính kèm Word/PDF/Excel
          </button>
        </div>

        <div className="flex items-end gap-2">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSubmit(e);
              }
            }}
            placeholder="Giao nhiệm vụ cho AI (Enter để gửi)..."
            className="flex-1 resize-none rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
          />
          <button
            type="submit"
            disabled={copilotLoading || !input.trim()}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </form>
    </aside>
  );
}
