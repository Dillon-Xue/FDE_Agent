// ============================================================================
// AI 模型配置类型（v1.2.0，模块 D）
// 区分云上（cloud）/ 本地（local）两类模型，保存连接参数。
// 原型阶段 apiKey 明文存 IndexedDB（见产品决策 #8），UI 密码框不回显。
// ============================================================================

/** AI 模型类型：云上 / 本地。 */
export type AiModelType = 'cloud' | 'local';

/** AI 模型配置（云上 / 本地）。原型阶段 apiKey 明文存 IndexedDB。 */
export interface AiModel {
  /** 模型 id（如 aimodel-local-ollama / aimodel-cloud-qwen）。 */
  id: string;
  /** 展示名。 */
  name: string;
  /** 云上 / 本地。 */
  type: AiModelType;
  /** 本地可为 http://localhost:11434；云上为网关地址。 */
  baseUrl: string;
  /** 模型名（如 qwen-max / llama3）。 */
  modelName: string;
  /** 云上必填，本地可空；UI 密码框不回显，明文落库。 */
  apiKey?: string;
  /** 备注。 */
  note?: string;
  /**
   * 反向关联行业（1:N）。由 industryAssocService 双写维护，
   * 用于「哪些行业关联了本模型」的反向派生（与 SopDoc/TemplateSet 一致）。
   * 原型阶段所有来源（种子 / 自定义 / 存储）均保证此字段为数组（缺省 []）。
   */
  industryIds: string[];
}
