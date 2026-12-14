'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  BookOpen,
  Bot,
  CheckSquare,
  FlaskConical,
  GitBranch,
  LayoutDashboard,
  Package,
  Power,
  Radar,
  RotateCcw,
  Search,
  ShieldAlert,
  ShoppingCart,
  Sparkles,
  Users,
} from 'lucide-react';
import { useAIAdmin } from './AIAdminProvider';
import { CommandBar } from './CommandBar';
import { CopilotDrawer } from './CopilotDrawer';
import { XRayModal } from '../shared/XRayModal';
import type { PolicyMode } from '@/types/ai';

const NAV_GROUPS = [
  {
    title: 'Quản trị bán hàng POS',
    items: [
      { label: 'Tổng quan POSMart', href: '/', icon: LayoutDashboard },
      { label: 'Máy POS & Kho (Inline AI)', href: '/products', icon: Package },
      { label: 'Đơn hàng POS (Inline AI)', href: '/orders', icon: ShoppingCart },
      { label: 'Khách hàng', href: '/customers', icon: Users },
    ],
  },
  {
    title: 'AI-Native Centers',
    items: [
      { label: 'Generative Dashboard', href: '/dashboard', icon: Sparkles },
      { label: 'AI Activity Center', href: '/tasks', icon: Activity },
      { label: 'AI Approval Center', href: '/approvals', icon: CheckSquare, badgeKey: 'approvals' as const },
      { label: 'AI Workflow Builder', href: '/workflows', icon: GitBranch },
      { label: 'Proactive AI Monitoring', href: '/monitoring', icon: Radar, badgeKey: 'alerts' as const },
    ],
  },
  {
    title: 'Tri thức & Kiểm soát',
    items: [
      { label: 'Knowledge (RAG) & Memory', href: '/knowledge', icon: BookOpen },
      { label: 'Audit Log & Rollback', href: '/audit', icon: ShieldAlert },
      { label: 'Learning Lab (12 Modules)', href: '/lab', icon: FlaskConical },
    ],
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    users,
    currentUserId,
    setCurrentUserId,
    settings,
    updateSettings,
    copilotOpen,
    setCopilotOpen,
    setCommandBarOpen,
    pendingApprovalCount,
    openAlertsCount,
    resetDemoDb,
  } = useAIAdmin();

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-50 text-slate-900">
      {/* Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-slate-900 text-slate-100 md:flex">
        <div className="flex items-center gap-2.5 border-b border-slate-800 px-4 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500 text-white shadow">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight">POSMart AI Admin</div>
            <div className="text-[11px] text-slate-400">AI-Native Demo · DeepSeek</div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.title}>
              <div className="px-2.5 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {group.title}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href;
                  const badge =
                    item.badgeKey === 'approvals'
                      ? pendingApprovalCount
                      : item.badgeKey === 'alerts'
                        ? openAlertsCount
                        : 0;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium transition ${
                        active
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{item.label}</span>
                      </span>
                      {badge > 0 && (
                        <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-slate-900">
                          {badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-slate-800 p-3">
          <button
            onClick={() => void resetDemoDb()}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/70 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset dữ liệu POS mẫu
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Header */}
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2.5">
          {/* Global Command Bar Trigger */}
          <button
            onClick={() => setCommandBarOpen(true)}
            className="flex min-w-[240px] flex-1 max-w-md items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-500 hover:border-indigo-300 hover:bg-white"
          >
            <span className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5 text-indigo-600" />
              <span>Tìm kiếm hoặc giao nhiệm vụ cho AI...</span>
            </span>
            <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
              ⌘K
            </kbd>
          </button>

          {/* Governance & Model Controls */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {/* RBAC Role Switcher */}
            <select
              value={currentUserId}
              onChange={(e) => setCurrentUserId(e.target.value)}
              title="Đổi vai trò RBAC để test AI Governance"
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  Role: {u.role} ({u.name.split('(')[0].trim()})
                </option>
              ))}
            </select>

            {/* Policy Mode */}
            <select
              value={settings.policy_mode}
              onChange={(e) => void updateSettings({ policy_mode: e.target.value as PolicyMode })}
              title="Chế độ kiểm soát AI Policy"
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500"
            >
              <option value="safe">Policy: An toàn (Safe)</option>
              <option value="balanced">Policy: Cân bằng (Balanced)</option>
              <option value="advanced">Policy: Nâng cao (Advanced)</option>
            </select>

            {/* DeepSeek Model Switcher */}
            <select
              value={settings.active_model}
              onChange={(e) => void updateSettings({ active_model: e.target.value })}
              title="Chọn model DeepSeek"
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-indigo-700 outline-none focus:border-indigo-500"
            >
              <option value="deepseek-flash">DeepSeek-V4.1-Flash</option>
              <option value="deepseek-v4-pro">DeepSeek-V4-Pro</option>
            </select>

            {/* Emergency Kill Switch */}
            <button
              onClick={() => void updateSettings({ kill_switch: !settings.kill_switch })}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                settings.kill_switch
                  ? 'bg-rose-600 text-white shadow'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
              title="Dừng khẩn cấp toàn bộ Tool Calling của AI"
            >
              <Power className="h-3.5 w-3.5" />
              {settings.kill_switch ? 'KILL SWITCH: ON' : 'Kill Switch'}
            </button>

            {/* Copilot Toggle */}
            <button
              onClick={() => setCopilotOpen(!copilotOpen)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                copilotOpen
                  ? 'bg-indigo-600 text-white'
                  : 'border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
              }`}
            >
              <Bot className="h-3.5 w-3.5" />
              Copilot
            </button>
          </div>
        </header>

        {/* Workspace + Right Copilot Drawer */}
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <main className="flex-1 overflow-y-auto p-5">{children}</main>
          <CopilotDrawer />
        </div>
      </div>

      <CommandBar />
      <XRayModal />
    </div>
  );
}
