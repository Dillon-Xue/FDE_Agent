// ============================================================================
// FDE Agent v2 领域模型（单一事实来源：PRD §六 / architecture-v2 §3 / interaction-spec §5）
// 本文件为类型主目录，v1 的 src/data/types.ts 已迁移至此。
// ============================================================================

/**
 * 行业标识。内置 13 个行业包使用固定 id（medical/finance/...），
 * 自定义行业包使用用户自由输入的 id，因此此处放宽为 string 以支持任意自定义 id。
 */
export type IndustryId = string;

/** 内置行业包的固定 id（用于区分内置与自定义）。 */
export const BUILTIN_INDUSTRY_IDS: IndustryId[] = [
  'medical',
  'finance',
  'manufacturing',
  'government',
  'retail',
  'energy',
  'lowaltitude',
  'aerospace',
  'entertainment',
  'insurance',
  'energystorage',
  'crossborder',
  'general',
];

/** AI 推理模式（PRD §十四 Q3）。 */
export type AiMode = 'local' | 'cloud' | 'forced-local';

/** 项目状态（继承 v1 + 扩展审计派生状态）。 */
export type ProjectStatus =
  | 'in-progress'
  | 'completed'
  | 'paused'
  | 'delayed'
  | 'soon-delayed'
  | 'deviated';

/** 风险灯状态。 */
export type RiskLight = 'green' | 'yellow' | 'red';

/** 文档格式。 */
export type DocFormat = 'docx' | 'xlsx' | 'pptx';

/** 审计级别（PRD §14）。 */
export type AuditLevel = 'success' | 'warning' | 'error' | 'info';

/** 行业包深度。 */
export type PackDepth = 'deep' | 'basic';

/** 风险等级。 */
export type RiskLevel = '高' | '中' | '低';

/** 知识库置信度。 */
export type Confidence = '高' | '中' | '低';

/** 知识库层级。 */
export type KnowledgeLayer = '行业' | '个人习惯' | 'SOP优化' | '模板';

/** 附件类型。 */
export type AttachKind = 'docx' | 'pdf' | 'image' | 'other';

/** 周期（起止日期，ISO yyyy-mm-dd）。 */
export interface Period {
  start: string;
  end: string;
}

/** 项目概述（v2 丰富字段，去决策人/使用者/反对者，PRD §6.1 / interaction-spec §5.1）。 */
export interface ProjectOverview {
  client: string;
  industryName: string;
  period: Period;
  budget: string;
  cost: string;
  customerNeeds: string;
  customerPainPoints: string;
  transformGoals: string;
  integrationSystems: string;
  customerTools: string;
  overview: string;
}

/** 项目级通用内容条目（v2 反馈③：AI切入/风险点/行业痛点改为项目级）。 */
export interface CommonItem {
  id: string;
  title: string;
  desc?: string;
  level?: string;
  category?: string;
  mitigation?: string;
  quantified?: string;
  source?: string;
  stageHint?: number[];
}

/** 项目级通用内容（被所有阶段计划卡与文档共享引用，单一维护源，避免各阶段重复维护）。 */
export interface CommonContent {
  aiEntryPoints: CommonItem[];
  riskPoints: CommonItem[];
  industryPainPoints: CommonItem[];
  /** 注意事项（项目级，所有阶段共用）。 */
  notes: string[];
  /** AI 受限点（项目级）。 */
  aiLimitations: string[];
  /** 架构提示（项目级）。 */
  archHints: string[];
  /** 客户汇报要点（项目级）。 */
  reportPoints: string[];
}

/** 时间窗（周 + 剩余天数 + 实际日期）。 */
export interface TimeWindow {
  startWeek: number;
  endWeek: number;
  remainingDays: number;
  /** 阶段开始日期（ISO yyyy-mm-dd，按项目起止 + durationWeight 推算）。 */
  startDate?: string;
  /** 阶段结束日期（ISO yyyy-mm-dd）。 */
  endDate?: string;
}

/** 计划卡任务项。 */
export interface TaskItem {
  id: string;
  text: string;
  done: boolean;
}

/** 阶段产入/产出项（v2 可编辑，含关联文档引用）。 */
export interface IOItem {
  id: string;
  name: string;
  filled: boolean;
  docRef?: string;
  attach?: string;
  /** 关联的 SopTemplate.templateId（生成计划时按输出物名称匹配，可选）。 */
  templateId?: string;
  /** 关联的 GeneratedDoc.id（已在线编辑并保存过时才有，可选）。 */
  docId?: string;
}

/** 阶段产入/产出集合。 */
export interface StageIO {
  inputs: IOItem[];
  outputs: IOItem[];
}

/** 风险项。 */
export interface RiskItem {
  text: string;
  level: RiskLevel;
}

/** 审计结论。 */
export interface AuditResult {
  severity: AuditLevel;
  deviation: boolean;
  note: string;
}

/** 单阶段计划卡（融合 SOP 通用 + 行业包阶段增强 + 项目级通用内容）。 */
export interface PlanCard {
  stage: number;
  name: string;
  goal: string;
  timeWindow: TimeWindow;
  tasks: TaskItem[];
  notes: string[];
  aiEntryPoints: string[];
  aiLimitations: string[];
  risks: RiskItem[];
  archHints: string[];
  reportPoints: string[];
  inputs: IOItem[];
  outputs: IOItem[];
  /** 阶段关键人物 / 角色（阶段卡头部统计展示，来源 sopStages.keyRoles）。 */
  keyPeople: string[];
  audit: AuditResult;
}

/** 阶段输出确认后的下游文档核对影响项（需求 3，按需计算不持久化）。 */
export interface DownstreamImpact {
  /** 受影响阶段号（1-7）。 */
  targetStageIdx: number;
  /** 受影响阶段名称（用户可见）。 */
  targetStageName: string;
  /** 受影响的下游文档名（输入物名称）。 */
  affectedDoc: string;
  /** 影响原因（依赖关系说明）。 */
  reason: string;
  /** 建议修改项。 */
  suggestedChanges: string[];
}

/** 完整项目（含生成的 7 张计划卡 + 项目级通用内容）。 */
export interface Project {
  projectId: string;
  name: string;
  industryId: IndustryId;
  industryName: string;
  aiMode: AiMode;
  status: ProjectStatus;
  currentStage: number;
  period: Period;
  sensitive: boolean;
  paused: boolean;
  deleted: boolean;
  createdAt: string;
  client: string;
  overview: ProjectOverview;
  common: CommonContent;
  stages: PlanCard[];
  requirementVersion: string;
}

/** 合规校验项（行业包强约束）。 */
export interface ComplianceCheck {
  id: string;
  stage: number;
  text: string;
  severity: 'block' | 'warn';
}

/**
 * 行业包的阶段增强。
 * 注释「可选字段，缺省则仅用 SOP 通用内容」：除 notes 外其余字段均为可选，
 * 数据层（industryPacks）按需补充，消费侧 planGenerator 以 `?? {}` 兜底合并。
 */
export interface StageEnrichment {
  notes: string[];
  aiEntryPoints?: string[];
  aiLimitations?: string[];
  risks?: RiskItem[];
  archHints?: string[];
  reportPoints?: string[];
  tasks?: string[];
}

/** 行业包知识库内容（六类）。 */
export interface IndustryKnowledge {
  notes: string[];
  painPoints: string[];
  difficulties: string[];
  policies: string[];
  processes: string[];
  workHabits: string[];
  unspokenRules: string[];
}

/** 行业包痛点（带行业包内查询结构）。 */
export interface PainPoint {
  id: string;
  title: string;
  quantified?: string;
  stageHint?: number[];
}

/** 行业包风险项（行业包维度）。 */
export interface RiskPoint {
  id: string;
  title: string;
  level: RiskLevel;
  stageHint?: number[];
}

/** 行业包 AI 切入点。 */
export interface AIEntry {
  id: string;
  title: string;
  stageHint?: number[];
}

/** 行业包资料（用户上传的行业参考资料，可预览/下载，二进制存储在 IndexedDB）。 */
export interface PackMaterial {
  id: string;
  /** 所属行业包 id（内置或自定义均可追加资料）。 */
  industryId: IndustryId;
  originalName: string;
  mime: string;
  /** 资料类型（用于图标与预览能力判断）。 */
  kind: 'docx' | 'xlsx' | 'pdf' | 'pptx' | 'txt' | 'zip' | 'other';
  size: number;
  /** 二进制内容（IndexedDB ArrayBuffer）。 */
  data: ArrayBuffer;
  /** 资料描述（可选）。 */
  description?: string;
  /** 分类标签（可选）。 */
  tags?: string[];
  createdAt: string;
}

/** 行业包状态（自定义包初始为 draft）。 */
export type PackStatus = 'draft' | 'published';

/** 行业包（13 深包，PRD §七 + 需求7/8 自定义行业包扩展）。 */
export interface IndustryPack {
  industryId: IndustryId;
  name: string;
  version: string;
  depth: PackDepth;
  knowledge: IndustryKnowledge;
  stageEnrichments: Partial<Record<number, StageEnrichment>>;
  complianceChecks: ComplianceCheck[];
  painPoints: PainPoint[];
  risks: RiskPoint[];
  aiEntryPoints: AIEntry[];

  /** 是否自定义行业包（内置包为 false/未定义）。 */
  custom?: boolean;
  /** 自定义包状态（内置包默认 published）。 */
  status?: PackStatus;
  /** 自定义包简介。 */
  description?: string;
  /** 行业资料列表（内置/自定义包均可在 UI 中追加，运行时由存储层注入）。 */
  materials?: PackMaterial[];
  /**
   * 关联 SOP 文档 id 列表（v1.1.0 新增）。
   * 本期仅作用于自定义行业包（可写）；内置 13 包只读，关联展示留 P2。
   * 与 sopLinks 边表双向同步：任一端编辑都会更新本字段。
   */
  sopIds?: string[];
}

/** 需求版本快照（PRD §十）。 */
export interface RequirementVersion {
  /** 所属项目（与 SQLite requirement_versions 表 project_id 列、Dexie 索引保持一致，便于按项目过滤）。 */
  projectId: string;
  version: string;
  createdAt: string;
  snapshot: { overview: ProjectOverview; common: CommonContent };
  linkedDocs: string[];
  changeNote: string;
}

/** 附件（导入文件留存，参与 RAG 参考）。 */
export interface Attachment {
  id: string;
  projectId: string;
  originalName: string;
  mime: string;
  kind: AttachKind;
  storedPath: string;
  embedded: boolean;
}

/** 知识库条目（四层）。 */
export interface KnowledgeEntry {
  id: string;
  layer: KnowledgeLayer;
  title: string;
  content: string;
  source: string;
  confidence: Confidence;
}

/** 项目筛选条件（StorageService.listProjects）。 */
export interface ProjectFilter {
  industry?: IndustryId;
  status?: ProjectStatus;
  stage?: number;
  search?: string;
}
