// ============================================================================
// CloudAIProvider —— 云上 dashscope（OpenAI 兼容）
// 开发调试期默认走此通道（qwen-plus + text-embedding-v4）。
// ============================================================================

import OpenAI from 'openai';
import type { AIProvider, ChatMessage, ChatOptions, ChatResult } from '../../types/ai';
import { AI_CONFIG } from './config';

export class CloudAIProvider implements AIProvider {
  readonly mode = 'cloud' as const;
  private client: OpenAI;

  constructor() {
    const c = AI_CONFIG.providers.cloud;
    this.client = new OpenAI({
      apiKey: c.apiKey,
      baseURL: c.baseUrl,
      dangerouslyAllowBrowser: true,
    });
  }

  isAvailable(): boolean {
    return AI_CONFIG.providers.cloud.apiKey.length > 0;
  }

  async chat(messages: ChatMessage[], opts?: ChatOptions): Promise<ChatResult> {
    const c = AI_CONFIG.providers.cloud;
    const completion = await this.client.chat.completions.create({
      model: c.llm,
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
      temperature: opts?.temperature ?? 0.7,
      max_tokens: opts?.maxTokens ?? 1500,
      ...(opts?.json ? { response_format: { type: 'json_object' } } : {}),
    });
    const text = completion.choices[0]?.message?.content ?? '';
    const usage = completion.usage
      ? { prompt: completion.usage.prompt_tokens, completion: completion.usage.completion_tokens }
      : undefined;
    return { text, usage };
  }

  async embed(text: string): Promise<number[]> {
    const c = AI_CONFIG.providers.cloud;
    const res = await this.client.embeddings.create({
      model: c.embedding,
      input: text,
    });
    return res.data[0]?.embedding ?? [];
  }
}
