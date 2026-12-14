'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { AITaskRecord, AppSettings, DemoUser, InputSource, UIContextPayload } from '@/types/ai';

export interface CopilotMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  task?: AITaskRecord;
  created_at: string;
}

interface AIAdminContextValue {
  users: DemoUser[];
  currentUserId: string;
  setCurrentUserId: (id: string) => void;
  currentUser: DemoUser | null;
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  pageContext: UIContextPayload;
  setPageContext: React.Dispatch<React.SetStateAction<UIContextPayload>>;
  copilotOpen: boolean;
  setCopilotOpen: (open: boolean) => void;
  copilotMessages: CopilotMessage[];
  copilotLoading: boolean;
  sendToCopilot: (
    prompt: string,
    options?: {
      source?: InputSource;
      execution_mode?: 'auto' | 'plan_only';
      extraContext?: Partial<UIContextPayload>;
      document_meta?: { filename: string; mime_type?: string; size?: number };
    }
  ) => Promise<AITaskRecord | null>;
  importCatalogFileToCopilot: (file: File) => Promise<AITaskRecord | null>;
  clearCopilot: () => void;
  commandBarOpen: boolean;
  setCommandBarOpen: (open: boolean) => void;
  xrayTask: AITaskRecord | null;
  setXrayTask: (task: AITaskRecord | null) => void;
  pendingApprovalCount: number;
  openAlertsCount: number;
  refreshTick: number;
  triggerRefresh: () => void;
  resetDemoDb: () => Promise<void>;
}

const defaultSettings: AppSettings = {
  policy_mode: 'balanced',
  active_model: 'deepseek-flash',
  kill_switch: false,
  mock_mode: false,
  proactive_auto_run: true,
};

const AIAdminContext = createContext<AIAdminContextValue | null>(null);

export function AIAdminProvider({ children }: { children: React.ReactNode }) {
  const [users, setUsers] = useState<DemoUser[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string>('admin_01');
  const [settings, setSettings] = useState<AppSettings>(defaultSettings);
  const [pageContext, setPageContext] = useState<UIContextPayload>({
    current_page: '/',
    selected_records: [],
    active_filters: {},
  });
  const [copilotOpen, setCopilotOpen] = useState<boolean>(true);
  const [copilotMessages, setCopilotMessages] = useState<CopilotMessage[]>([]);
  const [copilotLoading, setCopilotLoading] = useState<boolean>(false);
  const [commandBarOpen, setCommandBarOpen] = useState<boolean>(false);
  const [xrayTask, setXrayTask] = useState<AITaskRecord | null>(null);
  const [pendingApprovalCount, setPendingApprovalCount] = useState<number>(0);
  const [openAlertsCount, setOpenAlertsCount] = useState<number>(0);
  const [refreshTick, setRefreshTick] = useState<number>(0);

  const loadBootstrap = useCallback(async () => {
    try {
      const res = await fetch('/api/bootstrap', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      setUsers(data.users || []);
      setSettings(data.settings || defaultSettings);
      setPendingApprovalCount(data.overview?.pending_approvals_count || 0);
      setOpenAlertsCount(data.overview?.open_alerts_count || 0);
    } catch {
      // ignore initial boot network errors
    }
  }, []);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap, refreshTick]);

  // Global Cmd+K / Ctrl+K shortcut for AI Command Bar
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandBarOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const triggerRefresh = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  const updateSettings = useCallback(async (patch: Partial<AppSettings>) => {
    const res = await fetch('/api/ai/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const data = await res.json();
      setSettings(data.settings);
      setRefreshTick((t) => t + 1);
    }
  }, []);

  const sendToCopilot = useCallback(
    async (
      prompt: string,
      options?: {
        source?: InputSource;
        execution_mode?: 'auto' | 'plan_only';
        extraContext?: Partial<UIContextPayload>;
        document_meta?: { filename: string; mime_type?: string; size?: number };
      }
    ): Promise<AITaskRecord | null> => {
      setCopilotOpen(true);
      const userMsg: CopilotMessage = {
        id: `MSG-U-${Date.now()}`,
        role: 'user',
        content: prompt,
        created_at: new Date().toISOString(),
      };
      setCopilotMessages((prev) => [...prev, userMsg]);
      setCopilotLoading(true);

      try {
        const mergedContext: UIContextPayload = {
          current_page: options?.extraContext?.current_page ?? pageContext.current_page,
          selected_records: options?.extraContext?.selected_records ?? pageContext.selected_records,
          active_filters: options?.extraContext?.active_filters ?? pageContext.active_filters,
        };

        const res = await fetch('/api/ai/tasks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt,
            source: options?.source || 'admin_ui',
            user_id: currentUserId,
            context: mergedContext,
            execution_mode: options?.execution_mode || 'auto',
            document_meta: options?.document_meta,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          setCopilotMessages((prev) => [
            ...prev,
            {
              id: `MSG-A-${Date.now()}`,
              role: 'assistant',
              content: `Lỗi: ${data.error || 'Không thể xử lý yêu cầu.'}`,
              created_at: new Date().toISOString(),
            },
          ]);
          return null;
        }

        const task = data.task as AITaskRecord;
        setCopilotMessages((prev) => [
          ...prev,
          {
            id: `MSG-A-${Date.now()}`,
            role: 'assistant',
            content: task.agent_name,
            task,
            created_at: new Date().toISOString(),
          },
        ]);
        setRefreshTick((t) => t + 1);
        return task;
      } catch (err) {
        setCopilotMessages((prev) => [
          ...prev,
          {
            id: `MSG-A-${Date.now()}`,
            role: 'assistant',
            content: `Lỗi kết nối: ${err instanceof Error ? err.message : 'Unknown'}`,
            created_at: new Date().toISOString(),
          },
        ]);
        return null;
      } finally {
        setCopilotLoading(false);
      }
    },
    [currentUserId, pageContext]
  );

  const importCatalogFileToCopilot = useCallback(
    async (file: File): Promise<AITaskRecord | null> => {
      setCopilotOpen(true);
      setCopilotMessages((prev) => [
        ...prev,
        {
          id: `MSG-U-${Date.now()}`,
          role: 'user',
          content: `Đính kèm file nhập sản phẩm tự động: ${file.name} (${Math.round(file.size / 1024)} KB)`,
          created_at: new Date().toISOString(),
        },
      ]);
      setCopilotLoading(true);
      try {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('mode', 'auto_import');
        fd.append('user_id', currentUserId);

        const res = await fetch('/api/ai/products/import', {
          method: 'POST',
          body: fd,
        });
        const data = await res.json();
        if (!res.ok) {
          setCopilotMessages((prev) => [
            ...prev,
            {
              id: `MSG-A-${Date.now()}`,
              role: 'assistant',
              content: `Lỗi nhập file: ${data.error || 'Không thể xử lý tài liệu'}`,
              created_at: new Date().toISOString(),
            },
          ]);
          return null;
        }
        const task = data.task as AITaskRecord;
        setCopilotMessages((prev) => [
          ...prev,
          {
            id: `MSG-A-${Date.now()}`,
            role: 'assistant',
            content: task.agent_name,
            task,
            created_at: new Date().toISOString(),
          },
        ]);
        setRefreshTick((t) => t + 1);
        return task;
      } finally {
        setCopilotLoading(false);
      }
    },
    [currentUserId]
  );

  const clearCopilot = useCallback(() => setCopilotMessages([]), []);

  const resetDemoDb = useCallback(async () => {
    await fetch('/api/bootstrap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'reset' }),
    });
    setCopilotMessages([]);
    setRefreshTick((t) => t + 1);
  }, []);

  const currentUser = users.find((u) => u.id === currentUserId) ?? users[0] ?? null;

  return (
    <AIAdminContext.Provider
      value={{
        users,
        currentUserId,
        setCurrentUserId,
        currentUser,
        settings,
        updateSettings,
        pageContext,
        setPageContext,
        copilotOpen,
        setCopilotOpen,
        copilotMessages,
        copilotLoading,
        sendToCopilot,
        importCatalogFileToCopilot,
        clearCopilot,
        commandBarOpen,
        setCommandBarOpen,
        xrayTask,
        setXrayTask,
        pendingApprovalCount,
        openAlertsCount,
        refreshTick,
        triggerRefresh,
        resetDemoDb,
      }}
    >
      {children}
    </AIAdminContext.Provider>
  );
}

export function useAIAdmin() {
  const ctx = useContext(AIAdminContext);
  if (!ctx) throw new Error('useAIAdmin must be used inside AIAdminProvider');
  return ctx;
}
