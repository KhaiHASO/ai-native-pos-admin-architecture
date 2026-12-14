import type { PlanStep, ResolvedContext } from '@/types/ai';
import { callDeepSeek } from '../gateway/deepseek';
import { listRegisteredTools } from '../tools/registry';

export async function generateExecutionPlan(options: {
  goal: string;
  context: ResolvedContext;
  selectedAgent: string;
}): Promise<{
  steps: PlanStep[];
  llm_meta: {
    model: string;
    duration_ms: number;
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
    mode: 'live_deepseek' | 'mock';
  };
}> {
  const toolCatalog = listRegisteredTools()
    .map((t) => `- ${t.name} [${t.riskLevel}]: ${t.description}`)
    .join('\n');

  const llm = await callDeepSeek({
    responseFormat: 'json_object',
    temperature: 0.1,
    maxTokens: 900,
    messages: [
      {
        role: 'system',
        content: `Bạn là AI Planner trong hệ thống POSMart AI-Native Admin (${options.selectedAgent}).
Hãy chia mục tiêu quản trị thành 2 đến 4 bước thực thi rõ ràng, gắn đúng tên tool trong danh sách bên dưới.
Danh sách Tools:
${toolCatalog}

Trả về JSON:
{
  "steps": [
    {
      "id": "step_1",
      "title": "Mô tả bước ngắn gọn (Tiếng Việt)",
      "tool_hint": "tên.tool hoặc none",
      "reasoning": "Lý do cần bước này",
      "risk": "read" | "low" | "medium" | "high" | "forbidden"
    }
  ]
}`,
      },
      {
        role: 'user',
        content: `Mục tiêu: "${options.goal}"
Trang hiện tại: ${options.context.page}
Số bản ghi đang chọn: ${options.context.hydrated_records.length}
Vai trò người dùng: ${options.context.actor.role}
Chế độ kiểm soát: ${options.context.policy_mode}`,
      },
    ],
  });

  let steps: PlanStep[] = [];
  if (llm.mode === 'mock') {
    steps = [
      {
        id: 'step_1',
        title: 'Phân tích ngữ cảnh và dữ liệu POS liên quan',
        tool_hint: 'orders.list',
        reasoning: 'Thu thập dữ liệu hiện tại từ SQLite trước khi kết luận.',
        risk: 'read',
        status: 'pending',
      },
      {
        id: 'step_2',
        title: 'Tổng hợp kết quả và đề xuất hành động',
        reasoning: 'Định dạng kết quả thành Structured Output cho Generative UI.',
        risk: 'read',
        status: 'pending',
      },
    ];
  } else {
    try {
      const parsed = JSON.parse(llm.content) as { steps?: PlanStep[] };
      steps = (parsed.steps || []).slice(0, 5).map((s, idx) => ({
        id: s.id || `step_${idx + 1}`,
        title: s.title || `Bước ${idx + 1}`,
        tool_hint: s.tool_hint,
        reasoning: s.reasoning || '',
        risk: s.risk || 'read',
        status: 'pending',
      }));
    } catch {
      steps = [
        {
          id: 'step_1',
          title: 'Phân tích yêu cầu và gọi tool POS phù hợp',
          reasoning: 'Lập kế hoạch dự phòng khi parse JSON planner thất bại.',
          risk: 'read',
          status: 'pending',
        },
      ];
    }
  }

  return {
    steps,
    llm_meta: {
      model: llm.model,
      duration_ms: llm.duration_ms,
      prompt_tokens: llm.usage?.prompt_tokens,
      completion_tokens: llm.usage?.completion_tokens,
      total_tokens: llm.usage?.total_tokens,
      mode: llm.mode,
    },
  };
}
