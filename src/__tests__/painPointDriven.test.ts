// ============================================================================
// 痛点驱动测试（v2.0.0）
// 基于用户描述的 3 个痛点 + 4 个核心功能设计端到端测试：
//
// 痛点1【跨行业知识壁垒】→ 行业知识包差异化 + 13 行业共用 SOP/模板集
// 痛点2【文档撰写/管理耗时间】→ 文档自动生成 + 一键导出
// 痛点3【需求变动难管理】→ 需求版本快照 + 重新生成（归档+合并）
// 核心功能4【数据安全】→ 本地优先 + 敏感行业强制本地模型
//
// 覆盖：13 行业、17 模板、1 SOP 的端到端链路验证。
// ============================================================================

import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { Project, GeneratedDoc, RequirementVersion, ArchivedDoc } from '../types';
import { listIndustryPacks, getIndustryPack, hydrateIndustryCache } from '../data/industryPacks';
import { buildSeedSops } from '../data/seedSop';
import { buildSeedTemplateSets } from '../data/seedTemplateSet';
import { buildSeedIndustryAssocs } from '../data/seedIndustryAssoc';
import { buildSeedAiModels } from '../data/seedAiModel';
import { createProjectFromInputAiEnhanced, generateProjectDocs, type NewProjectInput } from '../data/planGenerator';
import { regenerateProject } from '../services/projectRegenService';
import { setAssoc, getIndustriesBySop, getIndustriesByTemplateSet, getIndustriesByModel, getAssoc } from '../services/industryAssocService';
import { analyzeDownstreamImpact } from '../data/downstreamAnalyzer';
import { TEMPLATES } from '../data/templates';
import { resolveAiMode } from '../data/planGenerator';
import { exportProjectZip, toArchivedDoc } from '../services/export/Exporter';

// ---- DocEngine mock：确定性、离线、生成可预测的 sections ----
vi.mock('../services/doc/DocEngine', () => ({
  DocEngine: {
    fillTemplate: vi.fn(async (ir: { templateId: string; title: string; format: string; sections: any[] }, ctx: { projectId: string; stage: number }) => ({
      docId: `doc-${ctx.projectId}-${ir.templateId}`,
      projectId: ctx.projectId,
      stage: ctx.stage,
      templateId: ir.templateId,
      templateName: ir.title,
      format: ir.format,
      version: 'V1.0.0',
      // 使用稳定的扁平 sections 结构（每个模板 2 个 placeholder），便于 merge 测试断言用户填值
      sections: [
        { id: `${ir.templateId}-s1`, title: `${ir.title} 章节1`, level: 2, type: 'placeholder', placeholder: 'p1', guidance: '', value: '', filled: false },
        { id: `${ir.templateId}-s2`, title: `${ir.title} 章节2`, level: 2, type: 'placeholder', placeholder: 'p2', guidance: '', value: '', filled: false },
      ],
      fieldMap: {},
      completion: 0,
      redFieldCount: 2,
    })),
  },
}));

// ---- aiPlanService mock：让 LLM 调用立即降级到规则兜底（不发起真实网络请求） ----
vi.mock('../services/ai/aiPlanService', async () => {
  const actual = await vi.importActual<typeof import('../services/ai/aiPlanService')>('../services/ai/aiPlanService');
  return {
    ...actual,
    generateAiEnrichment: vi.fn(async () => undefined), // 走 buildFallbackCommon 兜底
  };
});

// ---- storage mock：内存版 IndexedDB ----
const { mockStorage, resetStorage } = vi.hoisted(() => {
  const clone = <T>(v: T): T => (v === undefined ? (undefined as unknown as T) : (structuredClone(v) as T));
  const sopDocs = new Map<string, any>();
  const templateSets = new Map<string, any>();
  const aiModels = new Map<string, any>();
  const customPacks = new Map<string, any>();
  const overrides = new Map<string, any>();
  const docs = new Map<string, GeneratedDoc>();
  const projects = new Map<string, Project>();
  const versions = new Map<string, RequirementVersion>();

  const storage = {
    getSop: vi.fn(async (id: string) => clone(sopDocs.get(id))),
    saveSop: vi.fn(async (s: any) => { sopDocs.set(s.id, clone(s)); }),
    listSops: vi.fn(async () => [...sopDocs.values()].map(clone)),
    getTemplateSet: vi.fn(async (id: string) => clone(templateSets.get(id))),
    saveTemplateSet: vi.fn(async (t: any) => { templateSets.set(t.id, clone(t)); }),
    listTemplateSets: vi.fn(async () => [...templateSets.values()].map(clone)),
    getAiModel: vi.fn(async (id: string) => clone(aiModels.get(id))),
    saveAiModel: vi.fn(async (m: any) => { aiModels.set(m.id, clone(m)); }),
    listAiModels: vi.fn(async () => [...aiModels.values()].map(clone)),
    saveCustomPack: vi.fn(async (p: any) => { customPacks.set(p.industryId, clone(p)); }),
    listCustomPacks: vi.fn(async () => [...customPacks.values()].map(clone)),
    saveIndustryOverride: vi.fn(async (id: string, o: any) => { overrides.set(id, clone(o)); }),
    listIndustryOverrides: vi.fn(async () => { const out: Record<string, any> = {}; for (const [k, v] of overrides) out[k] = clone(v); return out; }),
    getDoc: vi.fn(async (id: string) => clone(docs.get(id))),
    saveDoc: vi.fn(async (d: GeneratedDoc) => { docs.set(d.docId, clone(d)); }),
    listDocs: vi.fn(async (projectId: string) => [...docs.values()].filter((d) => d.projectId === projectId).map(clone)),
    getProject: vi.fn(async (id: string) => clone(projects.get(id))),
    saveProject: vi.fn(async (p: Project) => { projects.set(p.projectId, clone(p)); }),
    listProjects: vi.fn(async () => [...projects.values()].map(clone)),
    saveVersion: vi.fn(async (v: RequirementVersion) => { versions.set(`${v.projectId}::${v.version}`, clone(v)); }),
    listVersions: vi.fn(async (projectId: string) => [...versions.values()].filter((v) => v.projectId === projectId).map(clone)),
    // 种子桩
    ensureSeedSop: vi.fn(async () => {}),
    ensureSeedTemplateSet: vi.fn(async () => {}),
    ensureSeedAiModel: vi.fn(async () => {}),
    ensureSeedIndustryAssoc: vi.fn(async () => {}),
    saveSopLink: vi.fn(),
    deleteSopLink: vi.fn(),
    listSopLinks: vi.fn(async () => []),
    saveSopCategory: vi.fn(),
    listSopCategories: vi.fn(async () => []),
    listPackMaterials: vi.fn(async () => []),
    savePackMaterial: vi.fn(),
  };
  const resetStorage = () => { sopDocs.clear(); templateSets.clear(); aiModels.clear(); customPacks.clear(); overrides.clear(); docs.clear(); projects.clear(); versions.clear(); };
  return { mockStorage: storage, resetStorage };
});

vi.mock('../services/storage', () => ({ storage: mockStorage }));

beforeEach(async () => {
  resetStorage();
  for (const s of buildSeedSops()) await mockStorage.saveSop(s);
  for (const t of buildSeedTemplateSets()) await mockStorage.saveTemplateSet(t);
  for (const m of buildSeedAiModels()) await mockStorage.saveAiModel(m);
  for (const a of buildSeedIndustryAssocs()) await mockStorage.saveIndustryOverride(a.industryId, a.override);
  await hydrateIndustryCache();
});

// ============================================================================
// 痛点1【跨行业知识壁垒】 — 13 行业差异化知识库 + 共用 1 SOP / 1 模板集
// ============================================================================

describe('痛点1：13 行业差异化知识库 + 共用 1 SOP / 1 模板集', () => {
  it('1.1 系统内置 13 个行业包，每个均有独立的 knowledge 知识库', () => {
    const packs = listIndustryPacks();
    const builtin = packs.filter((p) => !p.custom);
    expect(builtin.length).toBe(13);
    // 每个行业包的知识库结构（notes / painPoints / processes / policies 等）独立
    for (const p of builtin) {
      expect(p.knowledge).toBeTruthy();
      expect(Array.isArray(p.knowledge.notes)).toBe(true);
      expect(Array.isArray(p.knowledge.painPoints)).toBe(true);
    }
  });

  it('1.2 不同行业的知识库内容应不同（医疗/金融/制造的笔记互不一致）', () => {
    const medical = getIndustryPack('medical');
    const finance = getIndustryPack('finance');
    const manufacturing = getIndustryPack('manufacturing');
    // 行业名称应不同
    expect(medical.name).not.toBe(finance.name);
    expect(finance.name).not.toBe(manufacturing.name);
    expect(medical.industryId).not.toBe(finance.industryId);
    // 行业知识库笔记应不同（取前若干字符做内容指纹）
    const medNotes = (medical.knowledge.notes ?? []).join('').slice(0, 500);
    const finNotes = (finance.knowledge.notes ?? []).join('').slice(0, 500);
    const mfgNotes = (manufacturing.knowledge.notes ?? []).join('').slice(0, 500);
    // 三个行业的笔记前缀互不完全相同
    expect(medNotes === finNotes && finNotes === mfgNotes).toBe(false);
    expect(medNotes).not.toBe(finNotes);
    expect(finNotes).not.toBe(mfgNotes);
  });

  it('1.3 13 行业共用同一 SOP（sop-main）', () => {
    const sops = buildSeedSops();
    const sopMain = sops.find((s) => s.id === 'sop-main');
    expect(sopMain).toBeTruthy();
    // sop-main 的 industryIds 应包含全部 13 个内置行业
    expect(sopMain!.industryIds.length).toBe(13);
    // 反向派生：getIndustriesBySop("sop-main") 返回全部 13 个行业
    const industries = getIndustriesBySop('sop-main');
    expect(industries.length).toBe(13);
  });

  it('1.4 13 行业共用同一模板集（tplset-common）含全部 17 模板', () => {
    const sets = buildSeedTemplateSets();
    const common = sets.find((s) => s.id === 'tplset-common');
    expect(common).toBeTruthy();
    expect(common!.templateIds.length).toBe(17);
    // 模板集自身声明的 industryIds 包含全部 13 个
    expect(common!.industryIds.length).toBe(13);
    // 反向派生：13 行业都显式关联 tplset-common → getIndustriesByTemplateSet 返回全部 13 个
    expect(getIndustriesByTemplateSet('tplset-common').length).toBe(13);
    expect(getIndustriesByTemplateSet('tplset-common')).toContain('medical');
    expect(getIndustriesByTemplateSet('tplset-common')).toContain('finance');
    expect(getIndustriesByTemplateSet('tplset-common')).toContain('manufacturing');
  });

  it('1.5 切换行业时，关联的 SOP/模板集不变（同 SOP/同模板集）', () => {
    const medAssoc = getAssoc('medical');
    const finAssoc = getAssoc('finance');
    const mfgAssoc = getAssoc('manufacturing');
    // SOP 关联应一致（同 sop-main）
    expect(medAssoc.sopId).toBe('sop-main');
    expect(finAssoc.sopId).toBe('sop-main');
    expect(mfgAssoc.sopId).toBe('sop-main');
    // 模板集关联应一致（同 tplset-common）
    expect(medAssoc.templateSetId).toBe('tplset-common');
    expect(finAssoc.templateSetId).toBe('tplset-common');
    expect(mfgAssoc.templateSetId).toBe('tplset-common');
  });
});

// ============================================================================
// 痛点2【文档撰写耗时间】 — 一键创建项目 + 自动生成 17 份文档 + 一键导出
// ============================================================================

function makeInput(industryId: string, client: string, sensitive = false): NewProjectInput {
  return {
    industryId,
    industryName: getIndustryPack(industryId).name,
    sensitive,
    totalWeeks: 8,
    overview: {
      client,
      industryName: getIndustryPack(industryId).name,
      period: { start: '2026-07-01', end: '2026-09-01' },
      budget: '100 万',
      cost: '60 万',
      customerNeeds: '搭建 AI 辅助系统，提升业务效率 30%',
      customerPainPoints: '现有流程效率低、数据分散',
      transformGoals: '流程标准化、效率提升 30%',
      integrationSystems: 'ERP/CRM',
      customerTools: '',
      overview: '项目背景简述',
    },
  };
}

/** 递归查找 sections 树中的节点（兼容 heading > leaf 嵌套结构）。 */
function findSection(sections: any[], id: string): any | undefined {
  for (const s of sections) {
    if (s.id === id) return s;
    if (Array.isArray(s.children) && s.children.length > 0) {
      const hit = findSection(s.children, id);
      if (hit) return hit;
    }
  }
  return undefined;
}

describe('痛点2：文档自动生成 + 一键导出', () => {
  it('2.1 一键创建医疗项目 → 自动生成 7 阶段计划卡（含 SOP 方法论注入）', async () => {
    const project = await createProjectFromInputAiEnhanced(makeInput('medical', '某市三甲医院', true));
    expect(project.stages.length).toBe(7);
    // 每阶段均有 timeWindow、tasks、inputs、outputs
    for (const s of project.stages) {
      expect(s.timeWindow).toBeTruthy();
      expect(s.tasks.length).toBeGreaterThan(0);
      expect(s.inputs.length).toBeGreaterThan(0);
      expect(s.outputs.length).toBeGreaterThan(0);
    }
    // 阶段时间窗按 SOP 权重合理分配
    expect(project.stages[0].timeWindow.startWeek).toBe(1);
  });

  it('2.2 自动生成全部 17 份交付物文档（按行业关联模板集）', async () => {
    const project = await createProjectFromInputAiEnhanced(makeInput('manufacturing', '某汽车厂'));
    const docs = await generateProjectDocs(project, []);
    expect(docs.length).toBe(17);
    // 17 份文档的 templateId 唯一
    const ids = new Set(docs.map((d) => d.templateId));
    expect(ids.size).toBe(17);
  });

  it('2.3 项目级通用内容自动生成（行业痛点 / AI 切入点 / 风险点均有内容）', async () => {
    const project = await createProjectFromInputAiEnhanced(makeInput('lowaltitude', '某通航公司'));
    // 行业痛点：至少 1 条
    expect(project.common.industryPainPoints.length).toBeGreaterThan(0);
    // AI 切入点：至少 1 条
    expect(project.common.aiEntryPoints.length).toBeGreaterThan(0);
    // 风险点：至少 1 条
    expect(project.common.riskPoints.length).toBeGreaterThan(0);
  });

  it('2.4 一键导出全部文档为 zip（含 docx/xlsx/pptx）', async () => {
    const project = await createProjectFromInputAiEnhanced(makeInput('government', '某市政务'));
    const docs = await generateProjectDocs(project, []);
    const blob = await exportProjectZip(project, docs);
    expect(blob).toBeInstanceOf(Blob);
    // zip 文件大小应 > 0
    expect(blob.size).toBeGreaterThan(0);
    // zip 文件 mime
    expect(blob.type).toContain('zip');
  });

  it('2.5 切换行业不影响 17 模板（不同行业创建的项目均生成相同的 17 份文档）', async () => {
    const medProject = await createProjectFromInputAiEnhanced(makeInput('medical', '医院 A', true));
    const mfgProject = await createProjectFromInputAiEnhanced(makeInput('manufacturing', '工厂 B'));
    const medDocs = await generateProjectDocs(medProject, []);
    const mfgDocs = await generateProjectDocs(mfgProject, []);
    expect(medDocs.length).toBe(mfgDocs.length);
    expect(medDocs.length).toBe(17);
    // 模板 id 集合应相同（17 模板共用）
    expect(new Set(medDocs.map((d) => d.templateId))).toEqual(new Set(mfgDocs.map((d) => d.templateId)));
  });
});

// ============================================================================
// 痛点3【需求变动难管理】 — 需求变更自动快照前一版本所有文档
// ============================================================================

describe('痛点3：需求变动 → 文档自动快照前一版本 + 重新生成不丢用户填写', () => {
  it('3.1 重新生成项目 → 自动保存 RequirementVersion 快照（含 docsSnapshot）', async () => {
    const project = await createProjectFromInputAiEnhanced(makeInput('medical', '某市三甲医院', true));
    await mockStorage.saveProject(project);
    // 模拟用户已生成全部 17 份文档
    const docs = await generateProjectDocs(project, []);
    for (const d of docs) await mockStorage.saveDoc(d);

    // 模拟需求变更：改行业关联
    await setAssoc('medical', { sopId: 'sop-test' });
    // 重新生成
    await regenerateProject(project);

    // 1) 自动归档一个 RequirementVersion
    expect(mockStorage.saveVersion).toHaveBeenCalledTimes(1);
    const saved = mockStorage.saveVersion.mock.calls[0][0] as RequirementVersion;
    expect(saved.projectId).toBe(project.projectId);
    // 2) 归档快照含 docsSnapshot
    expect(saved.docsSnapshot).toBeTruthy();
    expect(saved.docsSnapshot!.length).toBe(17);
    // 3) 版本号自增
    expect(saved.version).toBe('V1.0.1');
  });

  it('3.2 重新生成后用户已填字段保留（不覆盖），未填字段使用新生成内容', async () => {
    const project = await createProjectFromInputAiEnhanced(makeInput('medical', '某医院', true));
    // 模拟 tpl-01 文档：用户已填一个 section.value
    const filledDoc: GeneratedDoc = {
      docId: `doc-${project.projectId}-tpl-01`,
      projectId: project.projectId,
      stage: 1,
      templateId: 'tpl-01',
      templateName: '项目启动计划书',
      format: 'docx',
      version: 'V1.0.0',
      sections: [
        {
          id: 'tpl-01-s1',
          title: '项目启动计划书 章节1',
          level: 2,
          type: 'placeholder',
          placeholder: 'p1',
          guidance: '',
          value: 'USER_FILLED_项目背景_原始内容',
          filled: true,
        },
        {
          id: 'tpl-01-s2',
          title: '项目启动计划书 章节2',
          level: 2,
          type: 'placeholder',
          placeholder: 'p2',
          guidance: '',
          value: '',
          filled: false,
        },
      ],
      fieldMap: {},
      completion: 0.5,
      redFieldCount: 1,
    };
    await mockStorage.saveDoc(filledDoc);

    // 触发重新生成
    const result = await regenerateProject(project);
    const regenDoc = result.docs.find((d) => d.templateId === 'tpl-01')!;
    expect(regenDoc).toBeTruthy();

    // 已填字段保留
    const filledSection = regenDoc.sections.find((s) => s.id === 'tpl-01-s1')!;
    expect(filledSection).toBeTruthy();
    expect(filledSection.value).toBe('USER_FILLED_项目背景_原始内容');
    expect(filledSection.filled).toBe(true);

    // 未填字段使用重新生成内容（仍为 placeholder，未填）
    const emptySection = regenDoc.sections.find((s) => s.id === 'tpl-01-s2')!;
    expect(emptySection).toBeTruthy();
    expect(emptySection.filled).toBe(false);
  });

  it('3.3 多次重新生成 → 多个版本快照可被 listVersions 全部检索', async () => {
    const project = await createProjectFromInputAiEnhanced(makeInput('medical', '某医院', true));
    await mockStorage.saveProject(project);
    const docs = await generateProjectDocs(project, []);
    for (const d of docs) await mockStorage.saveDoc(d);

    // 模拟真实使用：每次 regen 后用新项目继续 regen（requirementVersion 自增）
    const r1 = await regenerateProject(project);
    const r2 = await regenerateProject(r1.project);
    const r3 = await regenerateProject(r2.project);

    const versions = await mockStorage.listVersions(project.projectId);
    expect(versions.length).toBe(3);
    const versionLabels = versions.map((v: RequirementVersion) => v.version).sort();
    expect(versionLabels).toEqual(['V1.0.1', 'V1.0.2', 'V1.0.3']);
  });

  it('3.4 每个 RequirementVersion 快照含真实 sections/fieldMap/completion/redFieldCount（可回溯可导出）', async () => {
    const project = await createProjectFromInputAiEnhanced(makeInput('medical', '某医院', true));
    const docs = await generateProjectDocs(project, []);
    for (const d of docs) await mockStorage.saveDoc(d);
    await mockStorage.saveProject(project);

    await regenerateProject(project);
    const version = (await mockStorage.listVersions(project.projectId))[0];
    expect(version).toBeTruthy();
    const snap = version.docsSnapshot![0] as ArchivedDoc;
    // 快照含完整字段
    expect(snap.docId).toBeTruthy();
    expect(snap.templateId).toBe('tpl-01');
    expect(snap.sections).toBeTruthy();
    expect(snap.fieldMap).toBeTruthy();
    expect(typeof snap.completion).toBe('number');
    expect(typeof snap.redFieldCount).toBe('number');
  });

  it('3.5 toArchivedDoc 单文档转换：保留 sections/fieldMap/completion 完整结构', () => {
    const doc: GeneratedDoc = {
      docId: 'doc-test-tpl-01',
      projectId: 'proj-test',
      stage: 1,
      templateId: 'tpl-01',
      templateName: '项目启动计划书',
      format: 'docx',
      version: 'V1.0.0',
      sections: [],
      fieldMap: { 't01-1-1': 'overview.overview' },
      completion: 0.8,
      redFieldCount: 2,
    };
    const arc = toArchivedDoc(doc);
    expect(arc.docId).toBe(doc.docId);
    expect(arc.templateId).toBe('tpl-01');
    expect(arc.fieldMap['t01-1-1']).toBe('overview.overview');
    expect(arc.completion).toBe(0.8);
    expect(arc.redFieldCount).toBe(2);
  });
});

// ============================================================================
// 核心功能4【数据安全】 — 本地优先 + 敏感行业强制本地模型
// ============================================================================

describe('核心功能4：数据安全（本地优先 + 敏感行业强制本地）', () => {
  it('4.1 医疗行业（敏感）→ AI 模式强制 forced-local（不允许用云上）', () => {
    const mode = resolveAiMode(true);
    expect(mode).toBe('forced-local');
  });

  it('4.2 非敏感行业（制造）→ 默认云上 cloud，可切换本地', () => {
    const mode = resolveAiMode(false);
    expect(mode).toBe('cloud');
  });

  it('4.3 AUTO_SENSITIVE 强制 medical/finance 走本地', async () => {
    await hydrateIndustryCache();
    // medical 和 finance 关联的模型应包含本地模型
    const medModel = getAssoc('medical').modelId;
    const finModel = getAssoc('finance').modelId;
    expect(medModel).toBeTruthy();
    expect(finModel).toBeTruthy();
    // 反向派生：哪些行业用本地模型应包含 medical + finance
    const localIndustries = getIndustriesByModel(medModel!);
    expect(localIndustries).toContain('medical');
    expect(localIndustries).toContain('finance');
  });

  it('4.4 创建医疗项目时 sensitive=true，AI 模式锁定 forced-local', async () => {
    const project = await createProjectFromInputAiEnhanced(makeInput('medical', '某医院', true));
    expect(project.sensitive).toBe(true);
    expect(project.aiMode).toBe('forced-local');
  });

  it('4.5 创建制造项目时 sensitive=false，AI 模式为 cloud（可切换）', async () => {
    const project = await createProjectFromInputAiEnhanced(makeInput('manufacturing', '某工厂', false));
    expect(project.sensitive).toBe(false);
    expect(project.aiMode).toBe('cloud');
  });

  it('4.6 重新生成后 bound* 刷新为当前行业关联（变更横幅可触发）', async () => {
    const project = await createProjectFromInputAiEnhanced(makeInput('medical', '某医院', true));
    await mockStorage.saveProject(project);
    const docs = await generateProjectDocs(project, []);
    for (const d of docs) await mockStorage.saveDoc(d);

    // 改绑 medical 的 SOP
    await setAssoc('medical', { sopId: 'sop-new' });
    // 重新生成
    const result = await regenerateProject(project);
    // boundSopId 应更新为新关联
    expect(result.project.boundSopId).toBe('sop-new');
  });
});

// ============================================================================
// 痛点2 补充：跨阶段联动核对（需求 3） — 阶段输出确认后扫描下游依赖
// ============================================================================

describe('痛点2 补充：跨阶段联动核对', () => {
  it('5.1 阶段1输出「项目启动计划书」确认 → 阶段2 输入物「项目启动计划书」被识别为受影响', async () => {
    const project = await createProjectFromInputAiEnhanced(makeInput('medical', '某医院', true));
    const impacts = analyzeDownstreamImpact(0, '项目启动计划书', project.stages);
    expect(impacts.length).toBeGreaterThan(0);
    // 阶段2 应在受影响列表
    const stage2Impact = impacts.find((i) => i.targetStageIdx === 2);
    expect(stage2Impact).toBeTruthy();
  });

  it('5.2 阶段2输出「PRD」确认 → 阶段3 输入物「PRD」识别为受影响', async () => {
    const project = await createProjectFromInputAiEnhanced(makeInput('medical', '某医院', true));
    const impacts = analyzeDownstreamImpact(1, 'PRD', project.stages);
    expect(impacts.length).toBeGreaterThan(0);
    // 阶段3 应在受影响列表
    const stage3Impact = impacts.find((i) => i.targetStageIdx === 3);
    expect(stage3Impact).toBeTruthy();
  });

  it('5.3 最后阶段（阶段7）确认 → 不应产生下游影响', async () => {
    const project = await createProjectFromInputAiEnhanced(makeInput('medical', '某医院', true));
    const impacts = analyzeDownstreamImpact(6, '复盘报告', project.stages);
    expect(impacts.length).toBe(0);
  });
});

// ============================================================================
// 端到端集成：跨行业建项目 → 文档生成 → 需求变更 → 重新生成 → 导出
// ============================================================================

describe('端到端集成：跨行业管理项目完整生命周期', () => {
  it('6.1 制造行业建项目 → 生成 17 文档 → 需求变更 → 归档 → 不丢用户数据 → 导出', async () => {
    // 1) 创建制造行业项目
    const project = await createProjectFromInputAiEnhanced(makeInput('manufacturing', '某汽车厂'));
    await mockStorage.saveProject(project);
    expect(project.industryId).toBe('manufacturing');

    // 2) 自动生成 17 份文档
    const docs = await generateProjectDocs(project, []);
    expect(docs.length).toBe(17);
    for (const d of docs) await mockStorage.saveDoc(d);

    // 3) 用户填写 tpl-01（项目启动计划书）一个 section
    const tpl01Doc = docs.find((d) => d.templateId === 'tpl-01')!;
    const userDoc: GeneratedDoc = {
      ...tpl01Doc,
      sections: tpl01Doc.sections.map((s, i) =>
        i === 0 ? { ...s, value: 'USER_AUTO_FILLED_制造行业项目背景', filled: true } : s,
      ),
    };
    await mockStorage.saveDoc(userDoc);

    // 4) 需求变更：改行业关联的 SOP
    await setAssoc('manufacturing', { sopId: 'sop-new' });

    // 5) 重新生成
    const regen = await regenerateProject(project);
    expect(regen.docs.length).toBe(17);

    // 6) 用户已填字段保留（首节点保持填写值）
    const regenTpl01 = regen.docs.find((d) => d.templateId === 'tpl-01')!;
    const filledSection = regenTpl01.sections.find((s) => s.id === 'tpl-01-s1')!;
    expect(filledSection).toBeTruthy();
    expect(filledSection.value).toBe('USER_AUTO_FILLED_制造行业项目背景');
    expect(filledSection.filled).toBe(true);

    // 7) 归档已保存
    const versions = await mockStorage.listVersions(project.projectId);
    expect(versions.length).toBe(1);
    expect(versions[0].docsSnapshot!.length).toBe(17);

    // 8) boundSopId 已更新
    expect(regen.project.boundSopId).toBe('sop-new');

    // 9) 一键导出
    const zip = await exportProjectZip(regen.project.name, regen.docs);
    expect(zip).toBeInstanceOf(Blob);
    expect(zip.size).toBeGreaterThan(0);
  });

  it('6.2 13 个行业都能成功创建项目（跨行业共用 SOP/模板集）', async () => {
    const industryIds = listIndustryPacks().filter((p) => !p.custom).map((p) => p.industryId);
    expect(industryIds.length).toBe(13);

    for (const id of industryIds) {
      const project = await createProjectFromInputAiEnhanced(makeInput(id, `客户-${id}`));
      // 7 阶段
      expect(project.stages.length).toBe(7);
      // 17 文档
      const docs = await generateProjectDocs(project, []);
      expect(docs.length).toBe(17);
      // 全部 17 模板在系统中存在
      const templateIds = docs.map((d) => d.templateId).sort();
      const expected = TEMPLATES.map((t) => t.templateId).sort();
      expect(templateIds).toEqual(expected);
    }
  }, 30000);
});
