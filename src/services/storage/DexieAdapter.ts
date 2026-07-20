// ============================================================================
// DexieAdapter —— 基于 IndexedDB 的存储实现（dev 兜底，浏览器直接跑）
// 与 SQLite 表结构（schema.sql）保持字段一致，使架构切换零改动。
// ============================================================================

import Dexie, { type Table } from 'dexie';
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

interface SettingRow {
  key: string;
  value: string;
}

/**
 * 本地数据库。表结构对应 schema.sql：
 * projects / docs / versions / attachments / knowledge / settings
 * 自定义行业包与资料（v2 新增）：customPacks / packMaterials
 */
class FdeDatabase extends Dexie {
  projects!: Table<Project, string>;
  docs!: Table<GeneratedDoc, string>;
  versions!: Table<RequirementVersion, string>;
  attachments!: Table<Attachment, string>;
  knowledge!: Table<KnowledgeEntry, string>;
  settings!: Table<SettingRow, string>;
  customPacks!: Table<IndustryPack, string>;
  packMaterials!: Table<PackMaterial, string>;

  constructor() {
    super('fde-agent');
    this.version(1).stores({
      projects: 'projectId, industryId, status, currentStage, deleted, paused, name, client',
      docs: 'docId, projectId, stage',
      versions: 'version, projectId',
      attachments: 'id, projectId',
      knowledge: 'id, layer',
      settings: 'key',
    });
    // v2：新增自定义行业包与行业资料表（增量升级，仅声明新表）
    this.version(2).stores({
      customPacks: 'industryId',
      packMaterials: 'id, industryId',
    });
  }
}

export class DexieAdapter implements StorageService {
  private db: FdeDatabase;

  constructor() {
    this.db = new FdeDatabase();
  }

  async listProjects(filter?: ProjectFilter): Promise<Project[]> {
    let rows = await this.db.projects.filter((p) => !p.deleted).toArray();
    if (filter?.industry) rows = rows.filter((p) => p.industryId === filter.industry);
    if (filter?.status) rows = rows.filter((p) => p.status === filter.status);
    if (filter?.stage) rows = rows.filter((p) => p.currentStage === filter.stage);
    if (filter?.search) {
      const q = filter.search.trim().toLowerCase();
      rows = rows.filter(
        (p) => p.name.toLowerCase().includes(q) || p.client.toLowerCase().includes(q),
      );
    }
    // 默认按创建时间倒序
    rows.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    return rows;
  }

  async getProject(id: string): Promise<Project | undefined> {
    const p = await this.db.projects.get(id);
    return p && !p.deleted ? p : undefined;
  }

  async saveProject(p: Project): Promise<void> {
    await this.db.projects.put(p);
  }

  async softDeleteProject(id: string): Promise<void> {
    const p = await this.db.projects.get(id);
    if (p) await this.db.projects.put({ ...p, deleted: true });
  }

  async setPaused(id: string, paused: boolean): Promise<void> {
    const p = await this.db.projects.get(id);
    if (p) await this.db.projects.put({ ...p, paused });
  }

  async saveDoc(doc: GeneratedDoc): Promise<void> {
    await this.db.docs.put(doc);
  }

  async listDocs(projectId: string): Promise<GeneratedDoc[]> {
    return this.db.docs.where('projectId').equals(projectId).toArray();
  }

  async getDoc(docId: string): Promise<GeneratedDoc | undefined> {
    return this.db.docs.get(docId);
  }

  async saveVersion(v: RequirementVersion): Promise<void> {
    await this.db.versions.put(v);
  }

  async listVersions(projectId: string): Promise<RequirementVersion[]> {
    return this.db.versions.where('projectId').equals(projectId).toArray();
  }

  async saveAttachment(a: Attachment): Promise<void> {
    await this.db.attachments.put(a);
  }

  async listAttachments(projectId: string): Promise<Attachment[]> {
    return this.db.attachments.where('projectId').equals(projectId).toArray();
  }

  async saveKnowledge(e: KnowledgeEntry): Promise<void> {
    await this.db.knowledge.put(e);
  }

  async getSetting(key: string): Promise<string | undefined> {
    const row = await this.db.settings.get(key);
    return row?.value;
  }

  async setSetting(key: string, value: string): Promise<void> {
    await this.db.settings.put({ key, value });
  }

  // ---- 需求 7/8：自定义行业包 + 行业资料 ----

  async saveCustomPack(pack: IndustryPack): Promise<void> {
    await this.db.customPacks.put(pack);
  }

  async listCustomPacks(): Promise<IndustryPack[]> {
    return this.db.customPacks.toArray();
  }

  async getCustomPack(id: IndustryId): Promise<IndustryPack | undefined> {
    return this.db.customPacks.get(id);
  }

  async savePackMaterial(m: PackMaterial): Promise<void> {
    await this.db.packMaterials.put(m);
  }

  async listPackMaterials(industryId: IndustryId): Promise<PackMaterial[]> {
    return this.db.packMaterials.where('industryId').equals(industryId).toArray();
  }

  async updatePackMaterial(id: string, patch: Partial<PackMaterial>): Promise<void> {
    const existing = await this.db.packMaterials.get(id);
    if (existing) await this.db.packMaterials.put({ ...existing, ...patch, id });
  }

  async deletePackMaterial(id: string): Promise<void> {
    await this.db.packMaterials.delete(id);
  }
}
