// ============================================================================
// AI 配置（开发调试期凭证，来自 config/ai-providers.json）
// 渲染进程直接内联默认配置；prod 可由 Electron 主进程注入真实配置文件覆盖。
// 注意：此为开发期云上凭证，仅用于本地调试；敏感项目强制本地不触云。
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
      apiKey: 'sk-b819f4148f4c448a8d029c9b384d88c2',
      llm: 'qwen-plus-2025-09-11',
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
