// ============================================================================
// SOP 种子数据（v1.1.0）
// 由 src/data/sopStages.ts 的 7 阶段 SOP 骨架生成 7 条初始 SopDoc（source:'seed'）。
// 首次打开 SOP 且 sopDocs 为空时由 useSopStore.hydrate 触发写入存储层。
// ============================================================================

import type { SopDoc } from '../types/sop';
import { SOP_STAGES } from './sopStages';

/** 当前 ISO 时间（毫秒精度，确定性好于 toISOString 的秒级）。 */
function nowIso(): string {
  return new Date().toISOString();
}

/** 由 7 阶段 SOP 骨架生成 7 条种子 SOP 文档（Markdown 正文）。 */
export function buildSeedSops(): SopDoc[] {
  const now = nowIso();
  return SOP_STAGES.map((stage) => {
    const content = [
      `## 关键角色`,
      stage.keyRoles.length ? stage.keyRoles.join('、') : '（待补充）',
      '',
      `## 阶段目标`,
      stage.goal,
      '',
      `## 主要任务`,
      ...stage.tasks.map((t) => `- ${t}`),
      '',
      `## 注意事项`,
      ...stage.notes.map((n) => `- ${n}`),
      '',
      `## AI 切入点`,
      ...stage.aiEntryPoints.map((a) => `- ${a}`),
      '',
      `## AI 受限点`,
      ...stage.aiLimitations.map((a) => `- ${a}`),
      '',
      `## 风险提示`,
      ...stage.risks.map((r) => `- ${r.text}（${r.level}）`),
      '',
      `## 输入物`,
      ...stage.inputs.map((o) => `- ${o}`),
      '',
      `## 输出物`,
      ...stage.outputs.map((o) => `- ${o}`),
    ].join('\n');

    return {
      id: `sop-seed-${stage.stage}`,
      title: `阶段${stage.stage} · ${stage.name}`,
      content,
      tags: ['seed', `阶段${stage.stage}`],
      status: 'published',
      favorite: false,
      industryIds: [],
      source: 'seed',
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
  });
}
