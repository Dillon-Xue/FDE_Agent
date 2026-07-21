// ============================================================================
// ensureSeedSop 迁移判定测试（v1.2.0，修改点 1a）
// 验证 classifyLegacyStageFragments 能正确识别 v1.1.0 遗留的「阶段碎片」脏数据
// （按 id 模式 或 「标题以阶段开头 + 缺完整文档特征」判定），且不会误删
// 正常完整文档（sop-med / sop-gen）与用户自建 SOP。该纯函数即 ensureSeedSop
// 的迁移核心，幂等、可单测。
// ============================================================================

import { describe, it, expect } from 'vitest';
import { classifyLegacyStageFragments } from '../services/storage/DexieAdapter';
import type { SopDoc } from '../types/sop';

/** 构造一份最小 SopDoc，便于断言迁移判定。 */
function doc(p: { id: string; title: string; content: string }): SopDoc {
  return {
    id: p.id,
    title: p.title,
    content: p.content,
    summary: '',
    tags: [],
    status: 'published',
    favorite: false,
    industryIds: [],
    source: 'seed',
    version: 1,
    createdAt: '',
    updatedAt: '',
  };
}

describe('classifyLegacyStageFragments（v1.1.0 脏数据迁移）', () => {
  it('识别 sop-stage-* / stage-* 阶段碎片 id', () => {
    const docs = [
      doc({ id: 'sop-stage-1', title: '阶段一', content: '碎片内容' }),
      doc({ id: 'stage-3', title: '阶段三', content: '碎片内容' }),
      doc({ id: 'sop-med', title: '医疗SOP', content: '标准作业程序 全文' }),
      doc({ id: 'sop-gen', title: '通用SOP', content: '## 1 概述 全文' }),
    ];
    const ids = classifyLegacyStageFragments(docs);
    expect(ids).toContain('sop-stage-1');
    expect(ids).toContain('stage-3');
    expect(ids).not.toContain('sop-med');
    expect(ids).not.toContain('sop-gen');
  });

  it('标题以「阶段」开头且缺完整文档特征 → 判定为碎片（应删）', () => {
    const docs = [doc({ id: 'x1', title: '阶段七', content: '只有一句话，没有任何完整文档标记' })];
    expect(classifyLegacyStageFragments(docs)).toEqual(['x1']);
  });

  it('标题以「阶段」开头但含完整文档特征 → 保留（不误删）', () => {
    const docs = [doc({ id: 'x2', title: '阶段总览', content: '本文包含 标准作业程序 完整全文' })];
    expect(classifyLegacyStageFragments(docs)).toEqual([]);
  });

  it('用户自建 SOP（普通 id、标题非阶段）→ 保留', () => {
    const docs = [doc({ id: 'sop-user-1', title: '我的交付规范', content: '一些内容' })];
    expect(classifyLegacyStageFragments(docs)).toEqual([]);
  });

  it('混合存量：仅删阶段碎片，保留全部完整文档', () => {
    const docs = [
      doc({ id: 'sop-stage-1', title: '阶段一', content: '碎片' }),
      doc({ id: 'sop-med', title: '医疗', content: 'Standard Operating Procedure' }),
      doc({ id: 'sop-gen', title: '通用', content: '概述 内容' }),
      doc({ id: 'sop-other', title: '其它完整文档', content: '概述 内容' }),
    ];
    expect(classifyLegacyStageFragments(docs)).toEqual(['sop-stage-1']);
  });

  it('空列表 → 不删任何记录', () => {
    expect(classifyLegacyStageFragments([])).toEqual([]);
  });
});
