// ============================================================================
// 存储服务接口（architecture-v2 §3.2 / §7）
// 渲染进程只依赖此接口；dev 由 DexieAdapter(IndexedDB) 实现，
// prod 由 SqliteAdapter(better-sqlite3, 经 Electron fdeApi) 实现。
// ============================================================================

import type {
  Project,
  GeneratedDoc,
  RequirementVersion,
  Attachment,
  KnowledgeEntry,
  ProjectFilter,
  IndustryPack,
  PackMaterial,
  IndustryId,
  UserTemplate,
  SopDoc,
  SopCategory,
  SopIndustryLink,
  SopVersion,
  SopFilter,
} from '../../types';

export interface StorageService {
  /** 列出项目（支持筛选：行业/状态/阶段/搜索）。 */
  listProjects(filter?: ProjectFilter): Promise<Project[]>;
  /** 获取单个项目。 */
  getProject(id: string): Promise<Project | undefined>;
  /** 保存（新增或更新）项目。 */
  saveProject(p: Project): Promise<void>;
  /** 软删除项目（保留数据，可恢复）。 */
  softDeleteProject(id: string): Promise<void>;
  /** 暂停 / 恢复。 */
  setPaused(id: string, paused: boolean): Promise<void>;

  /** 保存阶段交付物文档。 */
  saveDoc(doc: GeneratedDoc): Promise<void>;
  /** 列出项目全部文档。 */
  listDocs(projectId: string): Promise<GeneratedDoc[]>;
  /** 获取单个文档。 */
  getDoc(docId: string): Promise<GeneratedDoc | undefined>;

  /** 保存需求版本快照。 */
  saveVersion(v: RequirementVersion): Promise<void>;
  /** 列出项目全部版本。 */
  listVersions(projectId: string): Promise<RequirementVersion[]>;

  /** 保存附件元数据。 */
  saveAttachment(a: Attachment): Promise<void>;
  /** 列出项目附件。 */
  listAttachments(projectId: string): Promise<Attachment[]>;

  /** 保存知识库条目。 */
  saveKnowledge(e: KnowledgeEntry): Promise<void>;
  /** 读取设置项。 */
  getSetting(key: string): Promise<string | undefined>;
  /** 写入设置项。 */
  setSetting(key: string, value: string): Promise<void>;

  // ---- 需求 7/8：自定义行业包 + 行业资料 ----

  /** 保存（新增或更新）自定义行业包。 */
  saveCustomPack(pack: IndustryPack): Promise<void>;
  /** 列出全部自定义行业包。 */
  listCustomPacks(): Promise<IndustryPack[]>;
  /** 获取单个自定义行业包。 */
  getCustomPack(id: IndustryId): Promise<IndustryPack | undefined>;

  /** 保存（新增或更新）行业资料（二进制 ArrayBuffer 落 IndexedDB）。 */
  savePackMaterial(m: PackMaterial): Promise<void>;
  /** 列出某行业包的全部资料。 */
  listPackMaterials(industryId: IndustryId): Promise<PackMaterial[]>;
  /** 局部更新资料（描述/标签）。 */
  updatePackMaterial(id: string, patch: Partial<PackMaterial>): Promise<void>;
  /** 删除资料。 */
  deletePackMaterial(id: string): Promise<void>;

  // ---- v1.1.0：用户自定义模板覆盖（userTemplates 表，绝不动内置 17 模板） ----

  /** 取单个用户模板覆盖。 */
  getUserTemplate(templateId: string): Promise<UserTemplate | undefined>;
  /** 保存（新增或更新）用户模板覆盖。 */
  saveUserTemplate(t: UserTemplate): Promise<void>;
  /** 列出全部用户模板覆盖。 */
  listUserTemplates(): Promise<UserTemplate[]>;
  /** 删除单个用户模板覆盖（还原为内置）。 */
  deleteUserTemplate(templateId: string): Promise<void>;

  // ---- v1.1.0：SOP 模块（sopDocs / sopCategories / sopLinks / sopVersions） ----

  /** 首次启动时填充种子 SOP（sopDocs 为空时写入；内置 7 条，source:'seed'）。 */
  ensureSeedSop(): Promise<void>;

  /** 保存（新增或更新）SOP 文档。 */
  saveSop(sop: SopDoc): Promise<void>;
  /** 取单个 SOP 文档。 */
  getSop(id: string): Promise<SopDoc | undefined>;
  /** 列出 SOP 文档（可选筛选：关键词/分类/标签/状态/行业/收藏）。 */
  listSops(filter?: SopFilter): Promise<SopDoc[]>;
  /** 删除 SOP 文档。 */
  deleteSop(id: string): Promise<void>;

  /** 保存（新增或更新）SOP 分类。 */
  saveSopCategory(c: SopCategory): Promise<void>;
  /** 列出全部 SOP 分类。 */
  listSopCategories(): Promise<SopCategory[]>;

  /** 保存（新增或更新）SOP-行业关联边。 */
  saveSopLink(link: SopIndustryLink): Promise<void>;
  /** 删除 SOP-行业关联边。 */
  deleteSopLink(id: string): Promise<void>;
  /** 列出关联边（可按 sopId / industryId 过滤）。 */
  listSopLinks(sopId?: string, industryId?: string): Promise<SopIndustryLink[]>;

  /** 保存 SOP 版本快照。 */
  saveSopVersion(v: SopVersion): Promise<void>;
  /** 列出某 SOP 的版本快照（按版本倒序）。 */
  listSopVersions(sopId: string): Promise<SopVersion[]>;
}
