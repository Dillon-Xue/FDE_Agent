// ============================================================================
// 归档导出单元测试（v1.2.0，模块 C）
// 关键不变量：
//   1) toArchivedDoc 镜像 GeneratedDoc 内容（去 projectId）；fromArchivedDoc 重建补回 projectId。
//   2) 往返转换保持 sections / completion / redFieldCount 一致。
//   3) exportSingleArchivedDoc 经 DocRenderer + saveAs 导出 .docx。
//   4) exportVersionDocs 将全部归档文档打包为 .zip 并经 saveAs 导出。
// 注：DocRenderer.renderToDocx 与 file-saver 在 jsdom 下不稳定，此处 mock 二者，仅验证导出编排。
// ============================================================================

import { describe, it, expect, vi } from 'vitest';
import type { ArchivedDoc, GeneratedDoc } from '../types';

// mock DocRenderer（避免真实 docx 渲染 / jsdom 限制）
vi.mock('../services/doc/DocRenderer', () => ({
  DocRenderer: {
    renderToDocx: vi.fn(async () => new Blob(['fake-docx'], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })),
  },
}));

// mock file-saver（避免 jsdom 下 saveAs 副作用）；用 vi.hoisted 提升 saveAs 定义
const { saveAs } = vi.hoisted(() => ({ saveAs: vi.fn() }));
vi.mock('file-saver', () => ({ saveAs }));

import { toArchivedDoc, fromArchivedDoc, exportSingleArchivedDoc, exportVersionDocs } from '../services/export/Exporter';

const sampleDoc: GeneratedDoc = {
  docId: 'doc-1',
  projectId: 'p1',
  stage: 1,
  templateId: 'tpl-01',
  templateName: '项目启动计划书',
  format: 'docx',
  version: 'V1.0.0',
  sections: [
    {
      id: 'h1',
      title: '文档信息',
      level: 1,
      type: 'heading',
      value: '',
      filled: false,
      children: [{ id: 'p1', title: '项目背景', level: 2, type: 'paragraph', value: '已填写内容', filled: true }],
    },
  ],
  fieldMap: { p1: 'overview.overview' },
  completion: 1,
  redFieldCount: 0,
};

describe('归档快照往返转换', () => {
  it('toArchivedDoc 镜像内容（去 projectId）', () => {
    const ad = toArchivedDoc(sampleDoc);
    expect(ad.docId).toBe('doc-1');
    expect((ad as Partial<ArchivedDoc>).projectId).toBeUndefined();
    expect(ad.sections).toEqual(sampleDoc.sections);
    expect(ad.completion).toBe(1);
    expect(ad.redFieldCount).toBe(0);
    expect(ad.templateName).toBe('项目启动计划书');
  });

  it('fromArchivedDoc 重建补回 projectId，内容一致', () => {
    const ad = toArchivedDoc(sampleDoc);
    const back = fromArchivedDoc(ad, 'p-new');
    expect(back.projectId).toBe('p-new');
    expect(back.docId).toBe('doc-1');
    expect(back.sections).toEqual(sampleDoc.sections);
    expect(back.completion).toBe(1);
    expect(back.redFieldCount).toBe(0);
  });

  it('往返保持字段完整', () => {
    const ad = toArchivedDoc(sampleDoc);
    const back = fromArchivedDoc(ad, 'p1');
    const ad2 = toArchivedDoc(back);
    expect(ad2).toEqual(ad);
  });
});

describe('导出编排', () => {
  it('exportSingleArchivedDoc → saveAs 导出 .docx', async () => {
    const ad = toArchivedDoc(sampleDoc);
    await exportSingleArchivedDoc(ad, 'p1', '项目A');
    expect(saveAs).toHaveBeenCalledTimes(1);
    const [, name] = saveAs.mock.calls[0];
    expect(name).toContain('项目启动计划书');
    expect(name).toContain('.docx');
  });

  it('exportVersionDocs → saveAs 导出 .zip 过程文档包', async () => {
    const ad = toArchivedDoc(sampleDoc);
    await exportVersionDocs('项目A', 'V1.0.1', 'p1', [ad, toArchivedDoc({ ...sampleDoc, docId: 'doc-2', templateName: '干系人清单' })]);
    expect(saveAs).toHaveBeenCalledTimes(1);
    const [, name] = saveAs.mock.calls[0];
    expect(name).toContain('V1.0.1');
    expect(name).toContain('.zip');
  });
});
