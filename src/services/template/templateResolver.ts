// ============================================================================
// templateResolver —— 模板「有效 IR」解析（v1.1.0，模板管理）
// 非破坏硬约束：内置 17 模板（src/data/templates.ts）永不修改；
// 自定义覆盖仅存 userTemplates 表。生成文档时优先用用户版 IR，否则回退内置 fallbackIr。
// ============================================================================

import { getTemplate } from '../../data/templates';
import { storage } from '../storage';
import type { TemplateIR } from '../../types/template';

/**
 * 取某模板的「有效 IR」。
 * 1) 若 userTemplates 命中（用户替换 / 编辑）→ 返回用户版 IR；
 * 2) 否则回退到内置模板的 fallbackIr。
 * @throws 当 templateId 在内置与用户表都不存在时抛错。
 */
export async function getEffectiveIr(templateId: string): Promise<TemplateIR> {
  const user = await storage.getUserTemplate(templateId);
  if (user) return user.ir;
  const tpl = getTemplate(templateId);
  if (!tpl) throw new Error(`未知模板：${templateId}`);
  return tpl.fallbackIr;
}
