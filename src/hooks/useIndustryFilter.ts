// ============================================================================
// useIndustryFilter —— 读取 URL 的 ?industry=<id> 过滤参数（v1.2.0，模块 E）
// 行业卡片/详情跳转 SOP / 模板集 / AI 模型页时携带该参数，
// 目标页据此过滤为仅该行业关联的「那一个」实体（1:1 故唯一）。无参数 = 展示全部。
// ============================================================================

import { useSearchParams } from 'react-router-dom';

/** 返回 ?industry 参数值（行业 id），无则返回 null。 */
export function useIndustryFilter(): string | null {
  const [params] = useSearchParams();
  return params.get('industry');
}
