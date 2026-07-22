// ============================================================================
// SqliteAdapter —— 基于 better-sqlite3 的存储实现（Electron 主进程，仅 prod）
// P0 阶段为「接口桩」：prod 由 Electron 主进程经 fdeApi 调用主进程的 SQLite，
// 渲染进程此处仅保留接口与类型兼容，真正实现在 T05 接入 Electron 时补全。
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
  AiModel,
  TemplateSet,
  IndustryAssocOverride,
} from '../../types';
import type { StorageService } from './StorageService';

/**
 * 渲染进程侧的 SQLite 适配器桩。
 * 真实实现将由 Electron preload 暴露的 window.fdeApi 桥接主进程 better-sqlite3。
 * 当前阶段（dev 跑 Vite）不会实例化本类；见 StorageService 工厂选择逻辑。
 */
export class SqliteAdapter implements StorageService {
  /** 主进程经 fdeApi 提供的底层调用句柄（prod 注入）。 */
  private readonly bridge: unknown;

  constructor(bridge?: unknown) {
    this.bridge = bridge;
  }

  private notImplemented(): never {
    throw new Error(
      'SqliteAdapter 为 prod 接口桩：P0 阶段请使用 DexieAdapter（IndexedDB）。' +
        'Electron 主进程 better-sqlite3 实现将在 T05 接入。',
    );
  }

  async listProjects(_filter?: ProjectFilter): Promise<Project[]> {
    return this.notImplemented();
  }
  async getProject(_id: string): Promise<Project | undefined> {
    return this.notImplemented();
  }
  async saveProject(_p: Project): Promise<void> {
    this.notImplemented();
  }
  async softDeleteProject(_id: string): Promise<void> {
    this.notImplemented();
  }
  async setPaused(_id: string, _paused: boolean): Promise<void> {
    this.notImplemented();
  }
  async saveDoc(_doc: GeneratedDoc): Promise<void> {
    this.notImplemented();
  }
  async listDocs(_projectId: string): Promise<GeneratedDoc[]> {
    return this.notImplemented();
  }
  async getDoc(_docId: string): Promise<GeneratedDoc | undefined> {
    return this.notImplemented();
  }
  async saveVersion(_v: RequirementVersion): Promise<void> {
    this.notImplemented();
  }
  async listVersions(_projectId: string): Promise<RequirementVersion[]> {
    return this.notImplemented();
  }
  async saveAttachment(_a: Attachment): Promise<void> {
    this.notImplemented();
  }
  async listAttachments(_projectId: string): Promise<Attachment[]> {
    return this.notImplemented();
  }
  async saveKnowledge(_e: KnowledgeEntry): Promise<void> {
    this.notImplemented();
  }
  async getSetting(_key: string): Promise<string | undefined> {
    return this.notImplemented();
  }
  async setSetting(_key: string, _value: string): Promise<void> {
    this.notImplemented();
  }

  // ---- 需求 7/8：自定义行业包 + 行业资料（prod 桩，T05 接入 Electron 时补全） ----

  async saveCustomPack(_pack: IndustryPack): Promise<void> {
    this.notImplemented();
  }
  async listCustomPacks(): Promise<IndustryPack[]> {
    return this.notImplemented();
  }
  async getCustomPack(_id: IndustryId): Promise<IndustryPack | undefined> {
    return this.notImplemented();
  }
  async deleteCustomPack(_id: IndustryId): Promise<void> {
    this.notImplemented();
  }
  async savePackMaterial(_m: PackMaterial): Promise<void> {
    this.notImplemented();
  }
  async listPackMaterials(_industryId: IndustryId): Promise<PackMaterial[]> {
    return this.notImplemented();
  }
  async updatePackMaterial(_id: string, _patch: Partial<PackMaterial>): Promise<void> {
    this.notImplemented();
  }
  async deletePackMaterial(_id: string): Promise<void> {
    this.notImplemented();
  }

  // ---- v1.1.0：用户自定义模板覆盖（prod 桩，T05 接入 Electron 时补全） ----

  async getUserTemplate(_templateId: string): Promise<UserTemplate | undefined> {
    return this.notImplemented();
  }
  async saveUserTemplate(_t: UserTemplate): Promise<void> {
    this.notImplemented();
  }
  async listUserTemplates(): Promise<UserTemplate[]> {
    return this.notImplemented();
  }
  async deleteUserTemplate(_templateId: string): Promise<void> {
    this.notImplemented();
  }

  // ---- v1.1.0：SOP 模块（prod 桩，T05 接入 Electron 时补全） ----

  async ensureSeedSop(): Promise<void> {
    this.notImplemented();
  }
  async saveSop(_sop: SopDoc): Promise<void> {
    this.notImplemented();
  }
  async getSop(_id: string): Promise<SopDoc | undefined> {
    return this.notImplemented();
  }
  async listSops(_filter?: SopFilter): Promise<SopDoc[]> {
    return this.notImplemented();
  }
  async deleteSop(_id: string): Promise<void> {
    this.notImplemented();
  }
  async saveSopCategory(_c: SopCategory): Promise<void> {
    this.notImplemented();
  }
  async listSopCategories(): Promise<SopCategory[]> {
    return this.notImplemented();
  }
  async saveSopLink(_link: SopIndustryLink): Promise<void> {
    this.notImplemented();
  }
  async deleteSopLink(_id: string): Promise<void> {
    this.notImplemented();
  }
  async listSopLinks(_sopId?: string, _industryId?: string): Promise<SopIndustryLink[]> {
    return this.notImplemented();
  }
  async saveSopVersion(_v: SopVersion): Promise<void> {
    this.notImplemented();
  }
  async listSopVersions(_sopId: string): Promise<SopVersion[]> {
    return this.notImplemented();
  }

  // ---- v1.2.0：模板集（模块 B，prod 桩，接入 Electron 时补全） ----

  async ensureSeedTemplateSet(): Promise<void> {
    this.notImplemented();
  }
  async saveTemplateSet(_ts: TemplateSet): Promise<void> {
    this.notImplemented();
  }
  async getTemplateSet(_id: string): Promise<TemplateSet | undefined> {
    return this.notImplemented();
  }
  async listTemplateSets(): Promise<TemplateSet[]> {
    return this.notImplemented();
  }
  async deleteTemplateSet(_id: string): Promise<void> {
    this.notImplemented();
  }

  // ---- v1.2.0：AI 模型（模块 D，prod 桩，接入 Electron 时补全） ----

  async ensureSeedAiModel(): Promise<void> {
    this.notImplemented();
  }
  async saveAiModel(_m: AiModel): Promise<void> {
    this.notImplemented();
  }
  async getAiModel(_id: string): Promise<AiModel | undefined> {
    return this.notImplemented();
  }
  async listAiModels(): Promise<AiModel[]> {
    return this.notImplemented();
  }
  async deleteAiModel(_id: string): Promise<void> {
    this.notImplemented();
  }

  // ---- v1.2.0：行业关联覆盖（模块 E，prod 桩，接入 Electron 时补全） ----

  async ensureSeedIndustryAssoc(): Promise<void> {
    this.notImplemented();
  }
  async saveIndustryOverride(_industryId: IndustryId, _override: IndustryAssocOverride): Promise<void> {
    this.notImplemented();
  }
  async getIndustryOverride(_industryId: IndustryId): Promise<IndustryAssocOverride | undefined> {
    return this.notImplemented();
  }
  async listIndustryOverrides(): Promise<Record<string, IndustryAssocOverride>> {
    return this.notImplemented();
  }
}
