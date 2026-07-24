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
  AiModel,
  TemplateSet,
  IndustryAssocOverride,
} from '../../types';
import type { StorageService } from './StorageService';
import { buildSeedSops } from '../../data/seedSop';
import { buildSeedTemplateSets } from '../../data/seedTemplateSet';
import { buildSeedAiModels } from '../../data/seedAiModel';
import { buildSeedIndustryAssocs } from '../../data/seedIndustryAssoc';

interface SettingRow {
  key: string;
  value: string;
}

/** 行业关联覆盖行（industry_overrides 表）。仅持久化三外键。 */
interface IndustryOverrideRow extends IndustryAssocOverride {
  industryId: string;
}

/**
 * 本地数据库。表结构对应 schema.sql：
 * projects / docs / versions / attachments / knowledge / settings
 * 自定义行业包与资料（v2）：customPacks / packMaterials
 * v1.1.0：userTemplates / sopDocs / sopCategories / sopLinks / sopVersions
 */

/**
 * 判定「v1.1.0 遗留的阶段碎片 SOP」应被清理的 id 集合（纯函数，幂等、可单测）。
 * 满足任一即视为脏数据（应删除）：
 *   1) id 形如 stage-* / sop-stage-* / stageN-* 等阶段碎片模式；
 *   2) title 以「阶段」开头 且 正文缺失完整文档特征
 *      （不含 标准作业程序 / Standard Operating Procedure / 概述 等标记）。
 * 正常完整文档（如 sop-med / sop-gen）不会被误删。
 */
export function classifyLegacyStageFragments(existing: SopDoc[]): string[] {
  const STAGE_ID_RE = /^(sop-)?stage[-_]/i;
  const FULL_DOC_MARKERS = [
    '标准作业程序',
    'Standard Operating Procedure',
    '# 概述',
    '## 1 概述',
    '# 1  概述',
    '概述',
  ];
  const isFragment = (doc: SopDoc): boolean => {
    if (STAGE_ID_RE.test(doc.id)) return true;
    const titleStartsWithStage = doc.title.startsWith('阶段');
    const lacksFullDoc = !FULL_DOC_MARKERS.some((m) => doc.content.includes(m));
    return titleStartsWithStage && lacksFullDoc;
  };
  return existing.filter(isFragment).map((d) => d.id);
}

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
  // v1.2.0：模板集 / AI 模型 / 行业关联覆盖
  templateSets!: Table<TemplateSet, string>;
  aiModels!: Table<AiModel, string>;
  industryOverrides!: Table<IndustryOverrideRow, string>;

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
    // v1.2.0：新增模板集 / AI 模型 / 行业关联覆盖三表（增量升级，仅声明新表）
    this.version(4).stores({
      templateSets: 'id',
      aiModels: 'id',
      industryOverrides: 'industryId',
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

  async deleteCustomPack(id: IndustryId): Promise<void> {
    await this.db.customPacks.delete(id);
    // 级联删除该行业的资料
    const materials = await this.db.packMaterials.where('industryId').equals(id).toArray();
    await this.db.packMaterials.bulkDelete(materials.map((m) => m.id));
    // 级联删除该行业的关联覆盖（内置包不会调用此方法）
    await this.db.industryOverrides.delete(id);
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
    const existing = await this.db.sopDocs.toArray();

    // 1) 迁移：清理 v1.1.0 遗留的「阶段碎片」脏数据（幂等，重复调用安全）。
    const staleIds = classifyLegacyStageFragments(existing);
    if (staleIds.length > 0) {
      await this.db.sopDocs.bulkDelete(staleIds);
    }

    // 2) 同步种子 SOP：删除旧种子（source:'seed' 且不在当前种子列表），写入缺失的新种子。
    const seeds = buildSeedSops();
    const seedIds = new Set(seeds.map((s) => s.id));
    const remaining = await this.db.sopDocs.toArray();
    const staleSeeds = remaining.filter((d) => d.source === 'seed' && !seedIds.has(d.id)).map((d) => d.id);
    if (staleSeeds.length > 0) {
      await this.db.sopDocs.bulkDelete(staleSeeds);
    }
    const haveIds = new Set(remaining.map((d) => d.id));
    const missing = seeds.filter((s) => !haveIds.has(s.id));
    if (missing.length > 0) {
      await this.db.sopDocs.bulkPut(missing);
    }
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

  // ---- v1.2.0：模板集（模块 B） ----

  async ensureSeedTemplateSet(): Promise<void> {
    const count = await this.db.templateSets.count();
    if (count > 0) return;
    const seeds = buildSeedTemplateSets();
    await this.db.templateSets.bulkPut(seeds);
  }

  async saveTemplateSet(ts: TemplateSet): Promise<void> {
    await this.db.templateSets.put(ts);
  }

  async getTemplateSet(id: string): Promise<TemplateSet | undefined> {
    return this.db.templateSets.get(id);
  }

  async listTemplateSets(): Promise<TemplateSet[]> {
    return this.db.templateSets.toArray();
  }

  async deleteTemplateSet(id: string): Promise<void> {
    await this.db.templateSets.delete(id);
  }

  // ---- v1.2.0：AI 模型（模块 D） ----

  async ensureSeedAiModel(): Promise<void> {
    const count = await this.db.aiModels.count();
    if (count > 0) return;
    const seeds = buildSeedAiModels();
    await this.db.aiModels.bulkPut(seeds);
  }

  async saveAiModel(m: AiModel): Promise<void> {
    await this.db.aiModels.put(m);
  }

  async getAiModel(id: string): Promise<AiModel | undefined> {
    return this.db.aiModels.get(id);
  }

  async listAiModels(): Promise<AiModel[]> {
    return this.db.aiModels.toArray();
  }

  async deleteAiModel(id: string): Promise<void> {
    await this.db.aiModels.delete(id);
  }

  // ---- v1.2.0：行业关联覆盖（模块 E） ----

  async ensureSeedIndustryAssoc(): Promise<void> {
    const seeds = buildSeedIndustryAssocs();
    for (const s of seeds) {
      const existing = await this.db.industryOverrides.get(s.industryId);
      if (existing) continue; // 幂等：已存在则跳过，避免覆盖用户修改
      await this.db.industryOverrides.put({ industryId: s.industryId, ...s.override });
    }
  }

  async saveIndustryOverride(industryId: IndustryId, override: IndustryAssocOverride): Promise<void> {
    await this.db.industryOverrides.put({ industryId, ...override });
  }

  async getIndustryOverride(industryId: IndustryId): Promise<IndustryAssocOverride | undefined> {
    const row = await this.db.industryOverrides.get(industryId);
    if (!row) return undefined;
    const { industryId: _id, ...rest } = row;
    return rest;
  }

  async listIndustryOverrides(): Promise<Record<string, IndustryAssocOverride>> {
    const rows = await this.db.industryOverrides.toArray();
    const map: Record<string, IndustryAssocOverride> = {};
    for (const r of rows) {
      const { industryId, ...rest } = r;
      map[industryId] = rest;
    }
    return map;
  }
}
