// ============================================================================
// ModelAIProvider —— 基于用户配置的 AI 模型创建 Provider（v1.2.0）
// 将 settings/ai-models 中保存的 AiModel 转换为 OpenAI 兼容客户端，
// 支持本地 Ollama 与云端 OpenAI 兼容网关。
// ============================================================================

import OpenAI from 'openai';
import type { AIProvider, ChatMessage, ChatOptions, ChatResult } from '../../types/ai';
import type { AiModel } from '../../types/aiModel';

/** 由 AiModel 配置创建可对话的 Provider。 */
export class ModelAIProvider implements AIProvider {
  readonly mode: 'cloud' | 'local' | 'forced-local';
  private client: OpenAI;
  private model: AiModel;

  constructor(model: AiModel) {
    this.model = model;
    this.mode = model.type === 'local' ? 'local' : 'cloud';
    const baseUrl = model.type === 'local'
      ? `${model.baseUrl.replace(/\/$/, '')}/v1`
      : model.baseUrl;
    this.client = new OpenAI({
      apiKey: model.apiKey || 'no-key',
      baseURL: baseUrl,
      dangerouslyAllowBrowser: true,
      timeout: 120 * 1000,
    });
  }

  isAvailable(): boolean {
    if (this.model.type === 'cloud') return !!this.model.apiKey;
    return !!this.model.baseUrl && !!this.model.modelName;
  }

  async chat(messages: ChatMessage[], opts?: ChatOptions): Promise<ChatResult> {
    const completion = await this.client.chat.completions.create({
      model: this.model.modelName,
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
      temperature: opts?.temperature ?? 0.7,
      max_tokens: opts?.maxTokens ?? 2000,
      ...(opts?.json ? { response_format: { type: 'json_object' } } : {}),
    });
    const text = completion.choices[0]?.message?.content ?? '';
    const usage = completion.usage
      ? { prompt: completion.usage.prompt_tokens, completion: completion.usage.completion_tokens }
      : undefined;
    return { text, usage };
  }

  async embed(_text: string): Promise<number[]> {
    // 嵌入能力按 P0 暂不接入；返回空向量避免阻塞。
    return [];
  }
}
