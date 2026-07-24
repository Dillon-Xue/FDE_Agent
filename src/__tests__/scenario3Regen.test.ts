// ============================================================================
// 场景3 / 场景4 集成测试（v2.0.0，模块 E 隐藏需求② + C）
// 场景3：取消+二次关联 → 项目变更横幅 → 重新生成
//   ② diffWithBound(projMed) 在行业关联变更后应 changed=true 且 fields 含变更项
//   ④ 重新生成：先自动归档（docsSnapshot 含当前文档）→ 按新配置重新生成
//      → 不覆盖用户已填字段（docId+sectionId 合并，filled 内容保留）→ 更新 bound* 为新配置
// 场景4 ①：需求归档版本的 docsSnapshot 应包含该版本全部文档的真实内容
//          （sections / fieldMap / completion / redFieldCount）
// 注：DocEngine mock 为确定性、离线；保证合并逻辑可精确断言用户已填字段不丢失。
// ============================================================================

import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { AiModel, TemplateSet, SopDoc, IndustryPack, Project, GeneratedDoc } from '../types';
import { regenerateProject } from '../services/projectRegenService';
import { diffWithBound, setAssoc } from '../services/industryAssocService';
import { hydrateIndustryCache } from '../data/industryPacks';
import { createDemoProject } from '../data/planGenerator';
import { buildSeedSops } from '../data/seedSop';
import { buildSeedTemplateSets } from '../data/seedTemplateSet';
import { buildSeedAiModels } from '../data/seedAiModel';

// ---- DocEngine mock：生成确定性文档，body 段落为空（未填），便于验证合并保留用户值 ----
vi.mock('../services/doc/DocEngine', () => ({
  DocEngine: {
    fillTemplate: vi.fn(async (ir: { templateId: string; title: string; format: string }, ctx: { projectId: string; stage: number }) => ({
      docId: `doc-${ctx.projectId}-${ir.templateId}`,
      projectId: ctx.projectId,
      stage: ctx.stage,
      templateId: ir.templateId,
      templateName: ir.title,
      format: ir.format,
      version: 'V1.0.0',
      sections: [
        {
          id: 'doc-head',
          title: ir.title,
          level: 1,
          type: 'heading',
          value: '',
          filled: true,
          children: [{ id: 'doc-body', title: '正文', level: 2, type: 'paragraph', value: '', filled: false, guidance: '填写正文' }],
        },
      ],
      fieldMap: {},
      completion: 0,
      redFieldCount: 1,
    })),
  },
}));

// ---- storage mock（内存版）----
const { mockStorage, resetStorage } = vi.hoisted(() => {
  const clone = <T>(v: T): T => (v === undefined ? (undefined as unknown as T) : (structuredClone(v) as T));
  const sopDocs = new Map<string, SopDoc>();
  const templateSets = new Map<string, TemplateSet>();
  const aiModels = new Map<string, AiModel>();
  const customPacks = new Map<string, IndustryPack>();
  const overrides = new Map<string, unknown>();
  const docs = new Map<string, GeneratedDoc>();
  const projects = new Map<string, Project>();
  const versions = new Map<string, unknown>();

  const storage = {
    // SOP
    getSop: vi.fn(async (id: string) => clone(sopDocs.get(id))),
    saveSop: vi.fn(async (s: SopDoc) => { sopDocs.set(s.id, clone(s) as SopDoc); }),
    listSops: vi.fn(async () => [...sopDocs.values()].map((v) => clone(v) as SopDoc)),
    // 模板集
    getTemplateSet: vi.fn(async (id: string) => clone(templateSets.get(id))),
    saveTemplateSet: vi.fn(async (t: TemplateSet) => { templateSets.set(t.id, clone(t) as TemplateSet); }),
    listTemplateSets: vi.fn(async () => [...templateSets.values()].map((v) => clone(v) as TemplateSet)),
    // AI 模型
    getAiModel: vi.fn(async (id: string) => clone(aiModels.get(id))),
    saveAiModel: vi.fn(async (m: AiModel) => { aiModels.set(m.id, clone(m) as AiModel); }),
    listAiModels: vi.fn(async () => [...aiModels.values()].map((v) => clone(v) as AiModel)),
    // 自定义行业包 / 关联覆盖
    saveCustomPack: vi.fn(async (p: IndustryPack) => { customPacks.set(p.industryId, clone(p) as IndustryPack); }),
    listCustomPacks: vi.fn(async () => [...customPacks.values()].map((v) => clone(v) as IndustryPack)),
    saveIndustryOverride: vi.fn(async (id: string, o: unknown) => { overrides.set(id, clone(o)); }),
    listIndustryOverrides: vi.fn(async () => { const out: Record<string, unknown> = {}; for (const [k, v] of overrides) out[k] = clone(v); return out; }),
    // 文档
    getDoc: vi.fn(async (id: string) => clone(docs.get(id))),
    saveDoc: vi.fn(async (d: GeneratedDoc) => { docs.set(d.docId, clone(d) as GeneratedDoc); }),
    listDocs: vi.fn(async (projectId: string) => [...docs.values()].filter((d) => d.projectId === projectId).map((v) => clone(v) as GeneratedDoc)),
    // 项目
    getProject: vi.fn(async (id: string) => clone(projects.get(id))),
    saveProject: vi.fn(async (p: Project) => { projects.set(p.projectId, clone(p) as Project); }),
    listProjects: vi.fn(async () => [...projects.values()].map((v) => clone(v) as Project)),
    // 版本
    saveVersion: vi.fn(async (v: unknown) => { versions.set(`${(v as { projectId: string }).projectId}::${(v as { version: string }).version}`, clone(v)); }),
    listVersions: vi.fn(async (projectId: string) => [...versions.values()].filter((v) => (v as { projectId: string }).projectId === projectId).map((v) => clone(v))),
    // 种子桩
    ensureSeedSop: vi.fn(async () => {}),
    ensureSeedTemplateSet: vi.fn(async () => {}),
    ensureSeedAiModel: vi.fn(async () => {}),
    ensureSeedIndustryAssoc: vi.fn(async () => {}),
    // 其余桩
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
  // 模拟种子行业关联（与生产一致：ensureSeedIndustryAssoc 写 override，而非 setAssoc）
  // medical 关联 sop-main + tplset-common（13 行业共用同一 SOP/模板集）
  await mockStorage.saveIndustryOverride('medical', { modelId: 'aimodel-local-ollama', sopId: 'sop-main', templateSetId: 'tplset-common' });
  await hydrateIndustryCache();
});

describe('场景3 ②：行业关联变更后 diffWithBound 驱动变更横幅', () => {
  it('原始配置下 diffWithBound(proj-med-001) = changed=false', () => {
    const projMed = createDemoProject();
    const diff = diffWithBound(projMed);
    expect(diff.changed).toBe(false);
  });

  it('改绑 medical.sopId 为 sop-gen 后，diffWithBound 应 changed=true 且 fields 含 "sop"', async () => {
    const projMed = createDemoProject();
    await setAssoc('medical', { sopId: 'sop-gen' });
    const diff = diffWithBound(projMed);
    expect(diff.changed).toBe(true);
    expect(diff.fields).toContain('sop');
  });
});

describe('场景3 ④ + 场景4 ①：点击「重新生成」→ 自动归档 + 合并保留用户字段 + 更新 bound*', () => {
  it('重新生成后：① 生成新版本且 docsSnapshot 非空且含真实内容；② 用户已填 section 值保留不覆盖；③ bound* 更新为新配置', async () => {
    const projMed = createDemoProject();
    // 模拟 proj-med-001 已存在用户填写的文档（tpl-01）
    const userFilledDoc: GeneratedDoc = {
      docId: 'doc-proj-med-001-tpl-01',
      projectId: 'proj-med-001',
      stage: 1,
      templateId: 'tpl-01',
      templateName: '项目启动计划书',
      format: 'docx',
      version: 'V1.0.0',
      sections: [
        {
          id: 'doc-head',
          title: '项目启动计划书',
          level: 1,
          type: 'heading',
          value: '',
          filled: true,
          children: [{ id: 'doc-body', title: '正文', level: 2, type: 'paragraph', value: 'USER FILLED 原始需求', filled: true, guidance: '填写正文' }],
        },
      ],
      fieldMap: { 'doc-body': 'overview.overview' },
      completion: 1,
      redFieldCount: 0,
    };
    await mockStorage.saveDoc(userFilledDoc);

    // 变更行业关联（模拟管理员改绑 sop-gen）：触发横幅
    await setAssoc('medical', { sopId: 'sop-gen' });

    // 重新生成
    const result = await regenerateProject(projMed);

    // ③ bound* 更新为新配置
    expect(result.project.boundSopId).toBe('sop-gen');
    expect(result.project.boundModelId).toBe('aimodel-local-ollama');
    expect(result.project.boundTemplateSetId).toBe('tplset-common');

    // ② 用户已填 section 值保留（不覆盖）
    const regenDoc = result.docs.find((d) => d.docId === 'doc-proj-med-001-tpl-01')!;
    expect(regenDoc).toBeTruthy();
    const body = regenDoc.sections.flatMap((s) => s.children ?? []).find((c) => c.id === 'doc-body')!;
    expect(body.value).toBe('USER FILLED 原始需求');
    expect(body.filled).toBe(true);

    // ① 自动归档：新版本已落库且 docsSnapshot 非空、含真实内容
    expect(mockStorage.saveVersion).toHaveBeenCalledTimes(1);
    const savedVersion = mockStorage.saveVersion.mock.calls[0][0] as {
      projectId: string; version: string; docsSnapshot?: Array<{ docId: string; sections: unknown[]; fieldMap: Record<string, string>; completion: number; redFieldCount: number }>;
    };
    expect(savedVersion.projectId).toBe('proj-med-001');
    expect(savedVersion.docsSnapshot).toBeTruthy();
    expect(savedVersion.docsSnapshot!.length).toBeGreaterThan(0);
    const snapDoc = savedVersion.docsSnapshot!.find((d) => d.docId === 'doc-proj-med-001-tpl-01')!;
    expect(snapDoc).toBeTruthy();
    expect(snapDoc.sections).toBeTruthy();
    expect(snapDoc.fieldMap).toBeTruthy();
    expect(typeof snapDoc.completion).toBe('number');
    expect(typeof snapDoc.redFieldCount).toBe('number');
    // 归档快照应保留用户填写内容
    const snapBody = (snapDoc.sections as Array<{ id: string; children?: Array<{ id: string; value: string }> }>)
      .flatMap((s) => s.children ?? [])
      .find((c) => c.id === 'doc-body')!;
    expect(snapBody.value).toBe('USER FILLED 原始需求');

    // 版本号自增（V1.0.0 → V1.0.1）
    expect(savedVersion.version).toBe('V1.0.1');
  });
});
