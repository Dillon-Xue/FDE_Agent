// ============================================================================
// AI 配置（默认占位，不含真实凭证）
// 使用前请在「设置 → AI 模型」中填入自己的 API Key。
// prod 可由 Electron 主进程注入配置文件覆盖。
// ============================================================================

export interface CloudConfig {
  type: string;
  baseUrl: string;
  apiKey: string;
  llm: string;
  embedding: string;
}

export interface LocalConfig {
  type: string;
  enabled: boolean;
  baseUrl: string;
  llm: string;
  embedding: string;
}

export interface AiConfig {
  defaultMode: 'cloud' | 'local';
  providers: {
    cloud: CloudConfig;
    local: LocalConfig;
  };
}

/** 开发期默认配置（与 config/ai-providers.json 保持一致）。 */
export const AI_CONFIG: AiConfig = {
  defaultMode: 'cloud',
  providers: {
    cloud: {
      type: 'aliyun-bailian',
      baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      apiKey: '',
      llm: 'qwen3.6-plus',
      embedding: 'text-embedding-v4',
    },
    local: {
      type: 'ollama',
      enabled: false,
      baseUrl: 'http://localhost:11434',
      llm: '',
      embedding: '',
    },
  },
};
