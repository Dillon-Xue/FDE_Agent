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
}
