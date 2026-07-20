// ============================================================================
// DexieAdapter —— 基于 IndexedDB 的存储实现（dev 兜底，浏览器直接跑）
// 与 SQLite 表结构（schema.sql）保持字段一致，使架构切换零改动。
// v1.1.0：新增 userTemplates / sopDocs / sopCategories / sopLinks / sopVersions 表。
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
  UserTemplate,
  SopDoc,
  SopCategory,
  SopIndustryLink,
  SopVersion,
  SopFilter,
} from '../../types';
import type { StorageService } from './StorageService';
import { buildSeedSops } from '../../data/seedSop';

interface SettingRow {
  key: string;
  value: string;
}

/**
 * 本地数据库。表结构对应 schema.sql：
 * projects / docs / versions / attachments / knowledge / settings
 * 自定义行业包与资料（v2）：customPacks / packMaterials
 * v1.1.0：userTemplates / sopDocs / sopCategories / sopLinks / sopVersions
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
  userTemplates!: Table<UserTemplate, string>;
  sopDocs!: Table<SopDoc, string>;
  sopCategories!: Table<SopCategory, string>;
  sopLinks!: Table<SopIndustryLink, string>;
  sopVersions!: Table<SopVersion, string>;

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
    // v1.1.0：新增用户模板覆盖与 SOP 全套表（增量升级）
    this.version(3).stores({
      userTemplates: 'templateId',
      sopDocs: 'id, status, favorite, categoryId, updatedAt',
      sopCategories: 'id, parentId',
      sopLinks: 'id, sopId, industryId',
      sopVersions: 'id, sopId, version',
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

  // ---- v1.1.0：用户自定义模板覆盖 ----

  async getUserTemplate(templateId: string): Promise<UserTemplate | undefined> {
    return this.db.userTemplates.get(templateId);
  }

  async saveUserTemplate(t: UserTemplate): Promise<void> {
    await this.db.userTemplates.put(t);
  }

  async listUserTemplates(): Promise<UserTemplate[]> {
    return this.db.userTemplates.toArray();
  }

  async deleteUserTemplate(templateId: string): Promise<void> {
    await this.db.userTemplates.delete(templateId);
  }

  // ---- v1.1.0：SOP 模块 ----

  async ensureSeedSop(): Promise<void> {
    const count = await this.db.sopDocs.count();
    if (count > 0) return;
    const seeds = buildSeedSops();
    await this.db.sopDocs.bulkPut(seeds);
  }

  async saveSop(sop: SopDoc): Promise<void> {
    await this.db.sopDocs.put(sop);
  }

  async getSop(id: string): Promise<SopDoc | undefined> {
    return this.db.sopDocs.get(id);
  }

  async listSops(filter?: SopFilter): Promise<SopDoc[]> {
    let rows = await this.db.sopDocs.toArray();
    if (filter?.categoryId) rows = rows.filter((s) => s.categoryId === filter.categoryId);
    if (filter?.status) rows = rows.filter((s) => s.status === filter.status);
    if (filter?.tag) rows = rows.filter((s) => s.tags.includes(filter.tag!));
    if (filter?.industryId) rows = rows.filter((s) => s.industryIds.includes(filter.industryId!));
    if (filter?.favorite) rows = rows.filter((s) => s.favorite);
    if (filter?.search) {
      const q = filter.search.trim().toLowerCase();
      rows = rows.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          s.content.toLowerCase().includes(q) ||
          s.tags.some((t) => t.toLowerCase().includes(q)),
      );
    }
    // 收藏置顶，其余按更新时间倒序
    rows.sort((a, b) => {
      if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
      return a.updatedAt < b.updatedAt ? 1 : -1;
    });
    return rows;
  }

  async deleteSop(id: string): Promise<void> {
    await this.db.sopDocs.delete(id);
    // 级联：删除该 SOP 的全部关联边与版本快照
    const links = await this.db.sopLinks.where('sopId').equals(id).toArray();
    await this.db.sopLinks.bulkDelete(links.map((l) => l.id));
    const versions = await this.db.sopVersions.where('sopId').equals(id).toArray();
    await this.db.sopVersions.bulkDelete(versions.map((v) => v.id));
  }

  async saveSopCategory(c: SopCategory): Promise<void> {
    await this.db.sopCategories.put(c);
  }

  async listSopCategories(): Promise<SopCategory[]> {
    return this.db.sopCategories.toArray();
  }

  async saveSopLink(link: SopIndustryLink): Promise<void> {
    await this.db.sopLinks.put(link);
  }

  async deleteSopLink(id: string): Promise<void> {
    await this.db.sopLinks.delete(id);
  }

  async listSopLinks(sopId?: string, industryId?: string): Promise<SopIndustryLink[]> {
    if (sopId) return this.db.sopLinks.where('sopId').equals(sopId).toArray();
    if (industryId) return this.db.sopLinks.where('industryId').equals(industryId).toArray();
    return this.db.sopLinks.toArray();
  }

  async saveSopVersion(v: SopVersion): Promise<void> {
    await this.db.sopVersions.put(v);
  }

  async listSopVersions(sopId: string): Promise<SopVersion[]> {
    const rows = await this.db.sopVersions.where('sopId').equals(sopId).toArray();
    rows.sort((a, b) => (a.version < b.version ? 1 : -1));
    return rows;
  }
}
