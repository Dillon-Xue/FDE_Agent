// ============================================================================
// AIProviderManager —— 路由 + 配置（architecture-v2 §1.4）
// 规则：
//  - 敏感项目（医疗/金融 或 用户标记）→ forced-local（Ollama，云端按钮置灰）
//  - 否则用设置默认（开发期 = cloud qwen）
//  - 本地未启用时降级提示
// ============================================================================

import type { AiMode } from '../../types';
import type { AIProvider, ChatMessage, ChatOptions, ChatResult } from '../../types/ai';
import { AI_CONFIG } from './config';
import { CloudAIProvider } from './CloudAIProvider';
import { LocalOllamaProvider } from './LocalOllamaProvider';
import { AIUnavailableError } from './AIProvider';

export class AIProviderManager {
  private cloud: CloudAIProvider;
  private local: LocalOllamaProvider;

  constructor() {
    this.cloud = new CloudAIProvider();
    this.local = new LocalOllamaProvider();
  }

  /**
   * 解析项目应使用的 AI 模式。
   * @param sensitive 是否敏感项目
   * @param preferLocal 用户是否偏好本地
   */
  resolveMode(sensitive: boolean, preferLocal = false): AiMode {
    if (sensitive || preferLocal) return 'forced-local';
    return AI_CONFIG.defaultMode === 'cloud' ? 'cloud' : 'local';
  }

  /** 取得对应的 provider。 */
  getProvider(mode: AiMode): AIProvider {
    if (mode === 'forced-local' || mode === 'local') {
      if (this.local.isAvailable()) return this.local;
      // 本地不可用：强制本地场景下抛错，否则回退云上（开发期）
      if (mode === 'forced-local') throw new AIUnavailableError();
      if (this.cloud.isAvailable()) return this.cloud;
      throw new AIUnavailableError();
    }
    if (this.cloud.isAvailable()) return this.cloud;
    throw new AIUnavailableError();
  }

  /** 便捷对话：按模式路由。 */
  async chat(mode: AiMode, messages: ChatMessage[], opts?: ChatOptions): Promise<ChatResult> {
    const provider = this.getProvider(mode);
    return provider.chat(messages, opts);
  }

  /** 便捷嵌入。 */
  async embed(mode: AiMode, text: string): Promise<number[]> {
    const provider = this.getProvider(mode);
    return provider.embed(text);
  }

  /** 当前云上通道是否可用（用于 UI 置灰判断）。 */
  cloudAvailable(): boolean {
    return this.cloud.isAvailable();
  }

  /** 当前本地通道是否可用。 */
  localAvailable(): boolean {
    return this.local.isAvailable();
  }
}

/** 全局单例（开发期默认云上 qwen）。 */
export const aiManager = new AIProviderManager();
