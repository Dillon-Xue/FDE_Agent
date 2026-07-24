// ============================================================================
// aiResolver —— 根据行业关联解析可用 AI Provider（v1.2.0）
// 优先级：行业绑定的模型 > 云上默认（AI_CONFIG）> 本地默认。
// ============================================================================

import type { IndustryId } from '../../types';
import type { AIProvider } from '../../types/ai';
import type { AiModel } from '../../types/aiModel';
import { storage } from '../storage';
import { getAssoc } from '../industryAssocService';
import { ModelAIProvider } from './ModelAIProvider';
import { AIProviderManager } from './AIProviderManager';

/** 全局默认管理器（保留开发期默认配置作为兜底）。 */
const defaultManager = new AIProviderManager();

/** 读取单个 AI 模型（异步）。 */
export async function getAiModelById(id: string): Promise<AiModel | undefined> {
  return storage.getAiModel(id);
}

/** 判断某行业是否已配置可用模型。 */
export async function hasConfiguredModel(industryId: IndustryId): Promise<boolean> {
  const assoc = getAssoc(industryId);
  if (!assoc.modelId) return false;
  const model = await getAiModelById(assoc.modelId);
  return !!model && new ModelAIProvider(model).isAvailable();
}

/**
 * 解析行业应使用的 AI Provider。
 * @param industryId 行业 id
 * @param sensitive 是否敏感项目（强制本地时优先本地模型；若无本地模型则仍用绑定模型）
 */
export async function resolveIndustryProvider(industryId: IndustryId, sensitive = false): Promise<AIProvider> {
  const assoc = getAssoc(industryId);
  console.log('[AI] 解析行业模型', { industryId, sensitive, assocModelId: assoc.modelId, assocSopId: assoc.sopId });

  // 1) 行业绑定模型
  if (assoc.modelId) {
    const model = await getAiModelById(assoc.modelId);
    if (model) {
      const provider = new ModelAIProvider(model);
      const available = provider.isAvailable();
      console.log('[AI] 行业绑定模型', { modelId: model.id, type: model.type, available });
      if (available) {
        // 敏感项目：若绑定的是本地模型，直接可用；若是云端模型，尝试找本地模型兜底
        if (sensitive && model.type !== 'local') {
          const localProvider = await findFirstLocalProvider();
          if (localProvider) {
            console.log('[AI] 敏感项目 fallback 到本地模型');
            return localProvider;
          }
        }
        return provider;
      }
    }
  }

  // 2) 敏感项目：找任意可用本地模型
  if (sensitive) {
    const localProvider = await findFirstLocalProvider();
    if (localProvider) {
      console.log('[AI] 敏感项目使用首个可用本地模型');
      return localProvider;
    }
  }

  // 3) 兜底默认管理器
  const mode = sensitive ? 'forced-local' : 'cloud';
  const provider = defaultManager.getProvider(mode);
  console.log('[AI] 使用默认 provider', { mode, providerType: provider.constructor.name });
  return provider;
}

/** 列出全部模型并返回第一个可用本地模型。 */
async function findFirstLocalProvider(): Promise<AIProvider | undefined> {
  const models = await storage.listAiModels();
  const local = models.find((m) => m.type === 'local');
  if (!local) return undefined;
  const provider = new ModelAIProvider(local);
  return provider.isAvailable() ? provider : undefined;
}

/** 便捷：直接对话（按行业解析模型）。 */
export async function chatWithIndustry(
  industryId: IndustryId,
  messages: { role: 'system' | 'user' | 'assistant'; content: string }[],
  opts?: { temperature?: number; maxTokens?: number; json?: boolean; sensitive?: boolean },
): Promise<{ text: string; usage?: { prompt: number; completion: number } }> {
  console.log('[AI] chatWithIndustry 开始', { industryId, messageCount: messages.length, opts });
  const provider = await resolveIndustryProvider(industryId, opts?.sensitive);
  const result = await provider.chat(messages, opts);
  console.log('[AI] chatWithIndustry 完成', {
    industryId,
    providerType: provider.constructor.name,
    textLength: result.text?.length ?? 0,
    usage: result.usage,
  });
  return result;
}
