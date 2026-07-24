// ============================================================================
// AI 模型种子数据（v2.0.0，由 build-seeds.mjs 生成）
// ============================================================================

import type { AiModel } from '../types';

export function buildSeedAiModels(): AiModel[] {
  return [
    {
      id: 'aimodel-local-ollama',
      name: '本地 Ollama（默认）',
      type: 'local',
      baseUrl: 'http://localhost:11434',
      modelName: 'qwen2.5:14b',
      apiKey: '',
      note: '本地推理，敏感数据不出域；默认用于医疗 / 金融行业。',
      industryIds: ['medical', 'finance'],
    },
    {
      id: 'aimodel-cloud-qwen',
      name: '通义千问（云端）',
      type: 'cloud',
      baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      modelName: 'qwen3.6-plus',
      apiKey: 'sk-b819f4148f4c448a8d029c9b384d88c2',
      note: '云端大模型，适合非敏感场景；性能强、无需本地算力。',
      industryIds: [],
    },
  ];
}
