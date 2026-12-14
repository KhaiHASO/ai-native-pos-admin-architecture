'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Command, Search, Sparkles, X } from 'lucide-react';
import { useAIAdmin } from './AIAdminProvider';

const QUICK_COMMANDS = [
  {
    label: 'Kiểm tra các đơn hàng POS quá hạn > 48h & soạn thông báo khách hàng',
    tag: 'Agent + Approval',
  },
  {
    label: 'Thống kê doanh thu và số lượng đơn theo từng trạng thái bằng SQL',
    tag: 'Text-to-SQL',
  },
  {
    label: 'Chính sách bảo hành máy POS Sunmi và ưu đãi khách hàng VIP như thế nào?',
    tag: 'RAG Hybrid Search',
  },
  {
    label: 'Kiểm tra thiết bị POS sắp hết hàng và đề xuất số lượng nhập kho',
    tag: 'Inventory Agent',
  },
  {
    label: 'Tạo workflow mỗi ngày lúc 8h sáng kiểm tra đơn quá hạn > 48h và báo đội vận hành',
    tag: 'Workflow Builder',
  },
];

const QUICK_ROUTES = [
  { label: 'Tổng quan POSMart', href: '/' },
  { label: 'Sản phẩm POS (Inline AI)', href: '/products' },
  { label: 'Đơn hàng POS (Inline AI)', href: '/orders' },
  { label: 'Generative Dashboard', href: '/dashboard' },
  { label: 'AI Activity Center', href: '/tasks' },
  { label: 'AI Approval Center', href: '/approvals' },
  { label: 'AI Workflow Builder', href: '/workflows' },
  { label: 'Proactive AI Monitoring', href: '/monitoring' },
  { label: 'Learning Lab (12 Modules)', href: '/lab' },
];

export function CommandBar() {
  const { commandBarOpen, setCommandBarOpen, sendToCopilot } = useAIAdmin();
  const [query, setQuery] = useState('');
  const router = useRouter();

  if (!commandBarOpen) return null;

  const filteredRoutes = QUICK_ROUTES.filter((r) =>
    r.label.toLowerCase().includes(query.toLowerCase())
  );

  async function handleExecutePrompt(promptText: string) {
    if (!promptText.trim()) return;
    setCommandBarOpen(false);
    setQuery('');
    await sendToCopilot(promptText.trim(), { source: 'command_bar' });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 pt-20 px-4 backdrop-blur-sm"
      onClick={() => setCommandBarOpen(false)}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleExecutePrompt(query);
          }}
          className="flex items-center gap-3 border-b border-slate-200 px-4 py-3.5"
        >
          <Sparkles className="h-5 w-5 text-indigo-600" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nhập mục tiêu quản trị POS bằng Tiếng Việt hoặc tìm trang... (Enter để giao AI)"
            className="flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
          />
          <button
            type="button"
            onClick={() => setCommandBarOpen(false)}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </form>

        <div className="max-h-96 overflow-y-auto p-3 space-y-4">
          {query.trim() && (
            <button
              onClick={() => void handleExecutePrompt(query)}
              className="flex w-full items-center justify-between rounded-xl bg-indigo-50 px-3.5 py-2.5 text-left text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
            >
              <span className="flex items-center gap-2">
                <Command className="h-4 w-4" />
                Giao nhiệm vụ cho AI Orchestrator: &ldquo;{query}&rdquo;
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          )}

          <div>
            <div className="px-2 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Lệnh AI gợi ý (Bán hàng máy POS)
            </div>
            <div className="space-y-1">
              {QUICK_COMMANDS.map((cmd) => (
                <button
                  key={cmd.label}
                  onClick={() => void handleExecutePrompt(cmd.label)}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-100"
                >
                  <span>{cmd.label}</span>
                  <span className="ml-2 shrink-0 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                    {cmd.tag}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="px-2 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Điều hướng nhanh
            </div>
            <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
              {filteredRoutes.map((r) => (
                <button
                  key={r.href}
                  onClick={() => {
                    router.push(r.href);
                    setCommandBarOpen(false);
                  }}
                  className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-600 hover:bg-slate-100"
                >
                  <Search className="h-3 w-3 text-slate-400" />
                  <span className="truncate">{r.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
