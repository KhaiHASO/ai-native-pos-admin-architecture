'use client';

import React from 'react';
import { ArrowDown, Bell, Bot, CheckCircle2, Clock, GitBranch, ShieldAlert, Wrench } from 'lucide-react';
import type { WorkflowNode } from '@/types/ai';

const NODE_STYLE: Record<WorkflowNode['type'], { bg: string; icon: React.ReactNode; tag: string }> = {
  trigger: {
    bg: 'border-indigo-300 bg-indigo-50 text-indigo-900',
    icon: <Clock className="h-4 w-4 text-indigo-600" />,
    tag: 'Trigger',
  },
  tool_call: {
    bg: 'border-sky-300 bg-sky-50 text-sky-900',
    icon: <Wrench className="h-4 w-4 text-sky-600" />,
    tag: 'Tool Call',
  },
  rule_condition: {
    bg: 'border-amber-300 bg-amber-50 text-amber-900',
    icon: <GitBranch className="h-4 w-4 text-amber-600" />,
    tag: 'Rule Condition',
  },
  ai_analyze: {
    bg: 'border-purple-300 bg-purple-50 text-purple-900',
    icon: <Bot className="h-4 w-4 text-purple-600" />,
    tag: 'LLM Analyze',
  },
  notify: {
    bg: 'border-emerald-300 bg-emerald-50 text-emerald-900',
    icon: <Bell className="h-4 w-4 text-emerald-600" />,
    tag: 'Notify',
  },
  approval: {
    bg: 'border-rose-300 bg-rose-50 text-rose-900',
    icon: <ShieldAlert className="h-4 w-4 text-rose-600" />,
    tag: 'Approval',
  },
  end: {
    bg: 'border-slate-300 bg-slate-100 text-slate-800',
    icon: <CheckCircle2 className="h-4 w-4 text-slate-600" />,
    tag: 'End',
  },
};

export function WorkflowGraph({ nodes }: { nodes: WorkflowNode[] }) {
  if (!nodes || nodes.length === 0) return null;

  return (
    <div className="flex flex-col items-center gap-2 py-2">
      {nodes.map((node, idx) => {
        const style = NODE_STYLE[node.type] || NODE_STYLE.end;
        return (
          <React.Fragment key={node.id}>
            <div className={`w-full max-w-md rounded-xl border px-3.5 py-2.5 shadow-sm ${style.bg}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-medium text-sm">
                  {style.icon}
                  <span>{node.label}</span>
                </div>
                <span className="rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide">
                  {style.tag}
                </span>
              </div>
              {node.type === 'rule_condition' && (
                <div className="mt-1.5 flex gap-3 text-xs opacity-80">
                  <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800">
                    Đúng → {node.next_true || 'Next'}
                  </span>
                  <span className="rounded bg-slate-200 px-1.5 py-0.5 text-slate-700">
                    Sai → {node.next_false || 'End'}
                  </span>
                </div>
              )}
              {node.type === 'tool_call' && Boolean(node.config?.tool) && (
                <div className="mt-1 font-mono text-[11px] opacity-75">
                  tool: {String(node.config.tool)}({JSON.stringify(node.config.args || {})})
                </div>
              )}
            </div>
            {idx < nodes.length - 1 && <ArrowDown className="h-4 w-4 text-slate-400" />}
          </React.Fragment>
        );
      })}
    </div>
  );
}
