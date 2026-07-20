// ============================================================================
// AI Provider 类型与基础实现（architecture-v2 §1.4）
// ============================================================================

import type { AIProvider, ChatMessage, ChatOptions, ChatResult } from '../../types/ai';

export type { AIProvider, ChatMessage, ChatOptions, ChatResult };

/** 统一异常：AI 不可用（如强制本地但 Ollama 未启）。 */
export class AIUnavailableError extends Error {
  constructor(message = 'AI 当前不可用（E_AI_UNAVAIL）') {
    super(message);
    this.name = 'AIUnavailableError';
  }
}
