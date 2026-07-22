// ============================================================================
// REQ 6 离线自动填实（composeNarrative）单元测试 + 集成测试
// 验证：AI 不可用时，DocEngine 用项目已填数据离线合成叙述段：
//   - 结构化字段（目标/需求/痛点/对接/预算/周期/风险/行业痛点/AI切入）
//     仍走 FieldMatcher 直填，fieldRef = overview.* / common.*
//   - 其余命中 composeNarrative 关键词的节点 → fieldRef = 'composed'，filled:true
//   - 真正无数据可拼的节点 → filled:false，redHint = '需填写'
// ============================================================================

import { describe, it, expect, vi } from 'vitest';
import { DocEngine, type FillContext } from '../services/doc/DocEngine';
import { getIndustryPack } from '../data/industryPacks';
import type { ProjectOverview, CommonContent, SectionNode, TemplateIR } from '../types';
import type { CommonItem } from '../types';

// 强制 AI 不可用 → 必须走 composeNarrative 兜底分支（确定性，跨整个测试文件生效）
vi.mock('../services/ai/AIProviderManager', () => ({
  AIProviderManager: class MockAIProviderManager {
    resolveMode() { return 'cloud'; }
    getProvider() {
      return {
        isAvailable: () => false,
        chat: vi.fn().mockRejectedValue(new Error('ai-offline')),
        embed: vi.fn().mockResolvedValue([]),
      };
    }
    chat() { return Promise.reject(new Error('ai-offline')); }
    embed() { return Promise.resolve([]); }
    cloudAvailable() { return false; }
    localAvailable() { return false; }
  },
  aiManager: { chat: vi.fn().mockRejectedValue(new Error('ai-offline')) },
}));

/** 构造一个段落/占位符节点（不触发 heading/table 分支）。 */
function para(id: string, title: string, guidance?: string): SectionNode {
  return {
    id,
    title,
    level: 1,
    type: 'paragraph',
    guidance,
    placeholder: undefined,
    value: '',
    filled: false,
  };
}

/** 富数据上下文：除 customerTools 故意留空外，其余字段均有值。 */
function buildContext(): FillContext {
  const overview: ProjectOverview = {
    client: '测试客户A',
    industryName: '医疗',
    period: { start: '2026-01-01', end: '2026-06-30' },
    budget: '100 万',
    cost: '60 万',
    customerNeeds: '建设智能化分诊与病历初写能力',
    customerPainPoints: '一线数据可得性差，人工耗时高',
    transformGoals: '分诊提速 30%，病历初写效率提升 50%',
    integrationSystems: 'HIS/EMR/PACS',
    customerTools: '', // 故意为空 → 用于验证「无数据→红字」
    overview: '本项目由甲乙合作，来源为既有系统升级',
  };

  const aiEntryPoints: CommonItem[] = [{ id: 'a1', title: '智能分诊' }];
  const riskPoints: CommonItem[] = [{ id: 'r1', title: '数据合规风险', level: '高' }];
  const industryPainPoints: CommonItem[] = [{ id: 'p1', title: '基层能力薄弱', quantified: '覆盖 80%' }];

  const common: CommonContent = {
    aiEntryPoints,
    riskPoints,
    industryPainPoints,
    notes: ['注意口径统一'],
    aiLimitations: ['涉密不可上云'],
    archHints: ['采用微服务'],
    reportPoints: ['周报重点'],
  };

  return {
    projectId: 'proj-test-req6',
    overview,
    common,
    pack: getIndustryPack('general'),
    stage: 1,
    aiMode: 'cloud',
    sensitive: false,
    attachments: [],
  };
}

/** 取 IR 中某个 id 的节点（扁平查找）。 */
function findNode(sections: SectionNode[], id: string): SectionNode | undefined {
  for (const s of sections) {
    if (s.id === id) return s;
    if (s.children) {
      const r = findNode(s.children, id);
      if (r) return r;
    }
  }
  return undefined;
}

describe('REQ 6 - composeNarrative 离线填实', () => {
  it('结构化字段走 FieldMatcher 直填（fieldRef = overview.* / common.*），不落 composeNarrative', async () => {
    const ctx = buildContext();
    const ir: TemplateIR = {
      format: 'docx',
      title: 'T',
      templateId: 'tpl-req6-struct',
      sections: [
        para('n-goal', '项目目标'),
        para('n-need', '客户需求'),
        para('n-pain', '客户痛点'),
        para('n-sys', '对接系统'),
        para('n-budget', '预算'),
        para('n-period', '计划周期'),
        para('n-risk', '项目风险点'),
        para('n-ip', '行业痛点'),
      ],
    };

    const doc = await DocEngine.fillTemplate(ir, ctx);

    const cases: Array<[string, string, string]> = [
      ['n-goal', 'overview.transformGoals', '分诊提速 30%'],
      ['n-need', 'overview.customerNeeds', '建设智能化分诊'],
      ['n-pain', 'overview.customerPainPoints', '一线数据可得性差'],
      ['n-sys', 'overview.integrationSystems', 'HIS/EMR/PACS'],
      ['n-budget', 'overview.budget', '100 万'],
      ['n-period', 'overview.period', '2026-01-01 ~ 2026-06-30'],
      ['n-risk', 'common.riskPoints', '数据合规风险'],
      ['n-ip', 'common.industryPainPoints', '基层能力薄弱'],
    ];

    for (const [id, fieldRef, expectStartsWith] of cases) {
      const n = findNode(doc.sections, id)!;
      expect(n.filled, `${id} 应已填`).toBe(true);
      expect(n.fieldRef, `${id} 应走 FieldMatcher`).toBe(fieldRef);
      expect(n.value, `${id} 值应非空`).toContain(expectStartsWith);
      expect(n.redHint, `${id} 不应标红`).toBeUndefined();
    }
  });

  it('命中 composeNarrative 关键词的节点 → fieldRef="composed" 且 filled:true', async () => {
    const ctx = buildContext();
    const ir: TemplateIR = {
      format: 'docx',
      title: 'T',
      templateId: 'tpl-req6-composed',
      sections: [
        para('n-arch', '部署拓扑设计'), // 架构/部署/拓扑 分支
        para('n-bottleneck', '业务瓶颈分析'), // 痛点(瓶颈) 分支
        para('n-core', '会议核心内容'), // 议程/核心内容 分支
        para('n-arch-fallback', '部署拓扑说明', '请描述网络与节点'), // 经 AI 失败回退到 composeNarrative
      ],
    };

    const doc = await DocEngine.fillTemplate(ir, ctx);

    const arch = findNode(doc.sections, 'n-arch')!;
    expect(arch.filled).toBe(true);
    expect(arch.fieldRef).toBe('composed');
    expect(arch.value).toContain('系统集成');

    const bottleneck = findNode(doc.sections, 'n-bottleneck')!;
    expect(bottleneck.filled).toBe(true);
    expect(bottleneck.fieldRef).toBe('composed');
    expect(bottleneck.value).toContain('一线数据可得性差');

    const core = findNode(doc.sections, 'n-core')!;
    expect(core.filled).toBe(true);
    expect(core.fieldRef).toBe('composed');
    expect(core.value).toContain('测试客户A');

    // 经「AI 不可用 → 回退 composeNarrative」路径的节点
    const archFallback = findNode(doc.sections, 'n-arch-fallback')!;
    expect(archFallback.filled).toBe(true);
    expect(archFallback.fieldRef).toBe('composed');
    expect(archFallback.value.length).toBeGreaterThan(0);
  });

  it('真正无数据可拼的节点 → filled:false 且 redHint="需填写"', async () => {
    const ctx = buildContext(); // customerTools = ''（无数据）
    // 注意：标题不含「客户」二字，避免被 FieldMatcher 的 client 关键词误命中
    const ir: TemplateIR = {
      format: 'docx',
      title: 'T',
      templateId: 'tpl-req6-red',
      sections: [para('n-tool', '工具选型说明')],
    };

    const doc = await DocEngine.fillTemplate(ir, ctx);
    const n = findNode(doc.sections, 'n-tool')!;
    expect(n.filled).toBe(false);
    expect(n.redHint).toBe('需填写');
    expect(n.fieldRef).toBeUndefined();
  });

  it('composeNarrative 空数据分支：行业痛点数组为空时该节点标红', async () => {
    const ctx = buildContext();
    ctx.common = { ...ctx.common, industryPainPoints: [] };
    // 用「行业难点」而非「行业痛点」：避免被 composeNarrative 的「痛点」分支（返回 customerPainPoints）截获
    const ir: TemplateIR = {
      format: 'docx',
      title: 'T',
      templateId: 'tpl-req6-red2',
      sections: [para('n-ip-empty', '行业难点分析')],
    };

    const doc = await DocEngine.fillTemplate(ir, ctx);
    const n = findNode(doc.sections, 'n-ip-empty')!;
    expect(n.filled).toBe(false);
    expect(n.redHint).toBe('需填写');
  });
});

describe('REQ 6 - generateProjectDocs 集成（离线）', () => {
  it('7 阶段文档生成不崩溃，且部署架构节点离线 compose 成功', async () => {
    const { createDemoProject, generateProjectDocs } = await import('../data/planGenerator');
    const { TEMPLATES } = await import('../data/templates');
    const project = createDemoProject();

    const docs = await generateProjectDocs(project);

    // 不崩溃且至少返回 1 份文档（实际为去重后的全部模板）
    expect(docs.length).toBeGreaterThanOrEqual(1);
    expect(docs.length).toBe(new Set(TEMPLATES.map((t) => t.templateId)).size);

    // 找到部署方案说明书（tpl-08）中的「4.1 部署拓扑」节点（c-deploy）：
    // 该标题含「部署/拓扑」但不含「概述/系统」，不被 FieldMatcher 命中，离线走 composeNarrative → fieldRef='composed'
    const deployDoc = docs.find((d) => d.templateId === 'tpl-08');
    expect(deployDoc, '应存在部署方案说明书 tpl-08').toBeDefined();
    const archNode = findNode(deployDoc!.sections, 'c-deploy');
    expect(archNode, 'tpl-08 应含部署拓扑节点 c-deploy').toBeDefined();
    expect(archNode!.filled).toBe(true);
    expect(archNode!.fieldRef).toBe('composed');
    expect(archNode!.value.length).toBeGreaterThan(0);
  });
});
