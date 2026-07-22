// ============================================================================
// AI 模型种子数据（v1.2.0，模块 D）
// 提供 1 个本地模型（ollama）+ 1 个云端模型（通义千问）。
// 首启 aiModels 为空时由 useAiModelStore.hydrate → DexieAdapter.ensureSeedAiModel 写入。
// 原型阶段 apiKey 明文存 IndexedDB（见产品决策 #8），UI 密码框不回显。
// ============================================================================

import type { AiModel } from '../types';

/** 构建种子 AI 模型（local + cloud 各 1 个）。 */
export function buildSeedAiModels(): AiModel[] {
  return [
    {
      id: 'aimodel-local-ollama',
      name: '本地 Ollama（默认）',
      type: 'local',
      baseUrl: 'http://localhost:11434',
      modelName: 'qwen2.5:14b',
      apiKey: '',
      note: '本地推理，敏感数据不出域；适合医疗 / 金融等敏感行业。',
      industryIds: ['medical'],
    },
    {
      id: 'aimodel-cloud-qwen',
      name: '通义千问（云端）',
      type: 'cloud',
      baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      modelName: 'qwen-max',
      apiKey: '',
      note: '云端大模型，适合非敏感场景；性能强、无需本地算力。',
      industryIds: [],
    },
  ];
}
