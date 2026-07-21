// ============================================================================
// LocalOllamaProvider —— 本地 Ollama（OpenAI 兼容）
// 用于敏感项目强制本地 / 生产期本地推理。开发期默认未启用（enabled=false）。
// ============================================================================

import OpenAI from 'openai';
import type { AIProvider, ChatMessage, ChatOptions, ChatResult } from '../../types/ai';
import { AI_CONFIG } from './config';

export class LocalOllamaProvider implements AIProvider {
  readonly mode = 'local' as const;
  private client: OpenAI | null = null;

  constructor() {
    const l = AI_CONFIG.providers.local;
    if (l.enabled && l.llm) {
      this.client = new OpenAI({
        apiKey: 'ollama',
        baseURL: `${l.baseUrl}/v1`,
        dangerouslyAllowBrowser: true,
      });
    }
  }

  isAvailable(): boolean {
    return this.client !== null;
  }

  async chat(messages: ChatMessage[], opts?: ChatOptions): Promise<ChatResult> {
    if (!this.client) throw new Error('本地 Ollama 未启用或未配置模型（E_AI_UNAVAIL）');
    const l = AI_CONFIG.providers.local;
    const completion = await this.client.chat.completions.create({
      model: l.llm,
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
      temperature: opts?.temperature ?? 0.7,
      max_tokens: opts?.maxTokens ?? 1500,
    });
    const text = completion.choices[0]?.message?.content ?? '';
    return { text };
  }

  async embed(_text: string): Promise<number[]> {
    // Ollama 嵌入在 P0 暂未接入（T05 深化）。
    return [];
  }
}
