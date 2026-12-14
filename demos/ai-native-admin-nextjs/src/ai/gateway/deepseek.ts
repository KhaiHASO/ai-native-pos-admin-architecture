import { getAppSettings } from '../settings/settings-service';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_call_id?: string;
  name?: string;
  tool_calls?: OpenAIToolCall[];
}

export interface OpenAIToolSchema {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface OpenAIToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

export interface DeepSeekResponse {
  content: string;
  tool_calls: OpenAIToolCall[];
  model: string;
  duration_ms: number;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
  mode: 'live_deepseek' | 'mock';
}

export async function callDeepSeek(options: {
  messages: ChatMessage[];
  tools?: OpenAIToolSchema[];
  responseFormat?: 'text' | 'json_object';
  model?: string;
  temperature?: number;
  maxTokens?: number;
}): Promise<DeepSeekResponse> {
  const settings = getAppSettings();
  const apiKey = process.env.DEEPSEEK_API_KEY;
  const baseUrl = (process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com').replace(/\/$/, '');
  const model = options.model || settings.active_model || 'deepseek-flash';
  const start = Date.now();

  if (settings.mock_mode || !apiKey) {
    return buildMockResponse(options.messages, model, Date.now() - start);
  }

  const body: Record<string, unknown> = {
    model,
    messages: options.messages,
    temperature: options.temperature ?? 0.2,
    max_tokens: Math.max(options.maxTokens ?? 4096, 2048),
    reasoning_effort: model.includes('pro') ? 'high' : 'low',
  };

  if (options.tools && options.tools.length > 0) {
    body.tools = options.tools;
    body.tool_choice = 'auto';
  }

  if (options.responseFormat === 'json_object') {
    body.response_format = { type: 'json_object' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);

  try {
    const res = await fetch(`${baseUrl}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`DeepSeek API lỗi (${res.status}): ${errText.slice(0, 300)}`);
    }

    const json = (await res.json()) as {
      model?: string;
      usage?: DeepSeekResponse['usage'];
      choices?: Array<{
        message?: {
          content?: string | null;
          tool_calls?: OpenAIToolCall[];
        };
      }>;
    };

    const msg = json.choices?.[0]?.message;
    return {
      content: msg?.content ?? '',
      tool_calls: msg?.tool_calls ?? [],
      model: json.model || model,
      duration_ms: Date.now() - start,
      usage: json.usage,
      mode: 'live_deepseek',
    };
  } finally {
    clearTimeout(timeout);
  }
}

function buildMockResponse(messages: ChatMessage[], model: string, durationMs: number): DeepSeekResponse {
  const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.content || '';
  return {
    content: JSON.stringify({
      summary: `[Mock Mode - ${model}] Đã nhận yêu cầu: "${lastUser.slice(0, 120)}". Bật API DeepSeek Live trong Cài đặt để dùng mô hình thật.`,
    }),
    tool_calls: [],
    model,
    duration_ms: durationMs,
    mode: 'mock',
  };
}
