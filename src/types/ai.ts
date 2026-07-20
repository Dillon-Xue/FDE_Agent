// ============================================================================
// AI Provider 抽象层类型（architecture-v2 §1.4 / §3.2）
// 统一 OpenAI 兼容接口：云上 dashscope(qwen) / 本地 Ollama。
// ============================================================================

/** 单条对话消息。 */
export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/** 对话选项。 */
export interface ChatOptions {
  temperature?: number;
  maxTokens?: number;
  /** 是否要求 JSON 输出（部分模型支持 response_format）。 */
  json?: boolean;
}

/** 对话结果。 */
export interface ChatResult {
  text: string;
  usage?: { prompt: number; completion: number };
}

/** AI Provider 统一接口。 */
export interface AIProvider {
  readonly mode: 'cloud' | 'local' | 'forced-local';
  /** 当前 provider 是否可用（如 Ollama 是否启动）。 */
  isAvailable(): boolean;
  /** 文本对话（用于叙述段撰写 / 字段抽取）。 */
  chat(messages: ChatMessage[], opts?: ChatOptions): Promise<ChatResult>;
  /** 文本向量（用于 RAG 检索，预留）。 */
  embed(text: string): Promise<number[]>;
}
