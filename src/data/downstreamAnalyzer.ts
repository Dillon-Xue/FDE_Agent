// ============================================================================
// 下游文档核对分析器（需求 3）
// 纯前端规则引擎，模拟「LLM 分析」：当某阶段输出被确认后，扫描后续阶段，
// 找出因该输出变化而可能不一致的下游文档，生成 DownstreamImpact 列表。
// 依赖关系依据 templates.ts 的 STAGE_OUTPUT_TEMPLATES / STAGE_INPUT_TEMPLATES
// （经 templateIdForOutput / templateIdForInput 判定）判断。
// ============================================================================

import type { PlanCard, DownstreamImpact } from '../types';
import { templateIdForOutput, templateIdForInput } from './templates';

/**
 * 分析某阶段输出确认后对下游文档的影响。
 *
 * @param currentStageIdx 当前完成的阶段在 allStages 中的数组下标（0 基）
 * @param confirmedOutputName 被确认的输出物名称（如「项目启动计划书」）
 * @param allStages 全部阶段计划卡（project.stages）
 * @returns 影响项列表（按阶段顺序），已完成阶段（stageIdx < currentStage）不参与
 */
export function analyzeDownstreamImpact(
  currentStageIdx: number,
  confirmedOutputName: string,
  allStages: PlanCard[],
): DownstreamImpact[] {
  const results: DownstreamImpact[] = [];
  const current = allStages[currentStageIdx];
  if (!current) return results;

  // 当前阶段输出的全部模板 id（被确认的输出所依赖的模板）
  const currentOutputTplIds = new Set<string>();
  for (const o of current.outputs) {
    const t = templateIdForOutput(current.stage, o.name);
    if (t) currentOutputTplIds.add(t);
  }
  // 显式纳入被确认的输出模板（即使名称未精确命中映射）
  const confirmedTpl = templateIdForOutput(current.stage, confirmedOutputName);
  if (confirmedTpl) currentOutputTplIds.add(confirmedTpl);

  for (let i = currentStageIdx + 1; i < allStages.length; i += 1) {
    const stage = allStages[i];

    // 1) 显式依赖：下游输入物引用的模板属于当前输出模板
    const dependentInputs = stage.inputs.filter((inp) => {
      const t = templateIdForInput(stage.stage, inp.name);
      return t !== undefined && currentOutputTplIds.has(t);
    });

    for (const inp of dependentInputs) {
      results.push({
        targetStageIdx: stage.stage,
        targetStageName: stage.name,
        affectedDoc: inp.name,
        reason: `依赖阶段${current.stage}输出「${confirmedOutputName}」对应的模板内容（${templateIdForInput(stage.stage, inp.name)}）`,
        suggestedChanges: [
          `同步「${confirmedOutputName}」的最新结论到「${inp.name}」`,
          `更新「${inp.name}」中引用上游输出的相关章节`,
        ],
      });
    }

    // 2) 通用语义提示：相邻下一阶段若无明确模板依赖，仍提示对齐范围/时间窗
    if (dependentInputs.length === 0 && i === currentStageIdx + 1) {
      const firstInput = stage.inputs[0];
      results.push({
        targetStageIdx: stage.stage,
        targetStageName: stage.name,
        affectedDoc: firstInput ? firstInput.name : `${stage.name}输入物`,
        reason: `阶段${current.stage}「${confirmedOutputName}」确认后，阶段${stage.stage}的输入物可能需对齐范围与时间窗`,
        suggestedChanges: ['核对阶段时间窗是否仍匹配', '更新引用上游输出的范围章节'],
      });
    }
  }

  return results;
}
