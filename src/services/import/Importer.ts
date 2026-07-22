// ============================================================================
// Importer —— 文件导入解析（docx/PDF/jpg/PNG → 字段回填 + 附件参考）
// PRD §九 / interaction-spec §4.10。
// 解析：docx(mammoth) / PDF(pdfjs-dist) / 图片(占位，OCR 在 T05)。
// 抽取：客户名称/行业/需求/时间/预算/痛点/目标 回填输入框；原文件作为附件。
// ============================================================================

import mammoth from 'mammoth';
// Vite 官方推荐：以 ?url 形式引入 worker，构建期可靠解析（避免 new URL 裸模块说明符问题）。
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { Attachment, AttachKind, ProjectOverview, Period, IndustryId } from '../../types';
import { chatWithIndustry } from '../ai/aiResolver';

export interface ImportResult {
  fields: Partial<ProjectOverview>;
  attachment: Attachment;
  text: string;
}

function detectKind(fileName: string, mime: string): AttachKind {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.docx') || mime.includes('word')) return 'docx';
  if (lower.endsWith('.pdf') || mime.includes('pdf')) return 'pdf';
  if (lower.endsWith('.png') || lower.endsWith('.jpg') || lower.endsWith('.jpeg') || mime.includes('image')) return 'image';
  return 'other';
}

/** 启发式字段抽取（离线可用，无需 AI）。 */
function heuristicFields(text: string, base: Partial<ProjectOverview>): Partial<ProjectOverview> {
  const out: Partial<ProjectOverview> = { ...base };
  const lines = text.split(/[\n\r]/).map((l) => l.trim()).filter(Boolean);

  const dates = text.match(/\d{4}-\d{1,2}-\d{1,2}/g) ?? [];
  if (dates.length >= 2 && !out.period) {
    const period: Period = { start: dates[0]!, end: dates[dates.length - 1]! };
    out.period = period;
  }

  const grab = (keys: string[], target: keyof ProjectOverview) => {
    if (out[target] && String(out[target]).trim()) return;
    for (const line of lines) {
      if (keys.some((k) => line.includes(k)) && line.length > 4) {
        const v = line.replace(new RegExp(`^.*?(${keys.join('|')})[：: ]*`), '').trim();
        if (v) {
          (out as Record<string, unknown>)[target as string] = v;
          return;
        }
      }
    }
  };

  grab(['客户', '甲方', '乙方', '建设单位', '公司', '医院', '银行', '工厂'], 'client');
  grab(['预算', '金额', '合同额', '合同金额'], 'budget');
  grab(['成本', '投入'], 'cost');
  grab(['需求', '要求'], 'customerNeeds');
  grab(['痛点', '现状', '问题'], 'customerPainPoints');
  grab(['目标', '改造', '建设目标'], 'transformGoals');
  grab(['对接', '集成系统', '系统'], 'integrationSystems');
  grab(['工具', '平台'], 'customerTools');
  grab(['背景', '概述', '简介', '来源'], 'overview');

  return out;
}

/** AI 增强抽取（可用时调用，失败回退启发式）。 */
async function aiExtract(
  text: string,
  industryId: IndustryId | undefined,
  sensitive: boolean,
  base: Partial<ProjectOverview>,
): Promise<Partial<ProjectOverview>> {
  if (!industryId) return base;
  try {
    const prompt = [
      '从以下文档中抽取项目字段，返回 JSON：',
      '{ "client":"", "period":{"start":"","end":""}, "budget":"", "cost":"", "customerNeeds":"", "customerPainPoints":"", "transformGoals":"", "integrationSystems":"", "customerTools":"", "overview":"" }',
      '只输出 JSON，不要解释。文档：',
      text.slice(0, 2000),
    ].join('\n');
    const res = await chatWithIndustry(
      industryId,
      [
        { role: 'system', content: '你是信息抽取助手，输出严格 JSON。' },
        { role: 'user', content: prompt },
      ],
      { temperature: 0.2, maxTokens: 800, json: true, sensitive },
    );
    const parsed = JSON.parse(res.text) as Partial<ProjectOverview>;
    return { ...base, ...parsed };
  } catch {
    return base;
  }
}

/**
 * 解析导入文件。
 * @param file 用户选择的文件
 * @param projectId 所属项目（新建前可为临时 id）
 * @param industryId 所属行业（用于调用行业关联的 AI 模型）
 * @param sensitive 是否敏感项目
 */
export async function importFile(
  file: File,
  projectId: string,
  industryId: IndustryId,
  sensitive: boolean,
): Promise<ImportResult> {
  const kind = detectKind(file.name, file.type);
  let text = '';

  if (kind === 'docx') {
    const buffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer: buffer });
    text = result.value;
  } else if (kind === 'pdf') {
    try {
      const pdfjs = await import('pdfjs-dist');
      // worker 配置（构建期由 Vite 解析为静态资源 URL）
      pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
      const buffer = await file.arrayBuffer();
      const doc = await pdfjs.getDocument({ data: buffer }).promise;
      const parts: string[] = [];
      for (let i = 1; i <= doc.numPages; i += 1) {
        const page = await doc.getPage(i);
        const content = await page.getTextContent();
        const strings = content.items.map((it) => (it as { str?: string }).str ?? '').join(' ');
        parts.push(strings);
      }
      text = parts.join('\n');
    } catch {
      text = '';
    }
  } else if (kind === 'image') {
    // 图片 OCR 在 T05（tesseract / qwen-vl）；P0 仅作为附件留存。
    text = '';
  }

  let fields = heuristicFields(text, {});
  if (text.trim()) fields = await aiExtract(text, industryId, sensitive, fields);

  const attachment: Attachment = {
    id: `att-${Date.now().toString(36)}`,
    projectId,
    originalName: file.name,
    mime: file.type || kind,
    kind,
    storedPath: `attachments/${projectId}/${file.name}`,
    embedded: false,
  };

  return { fields, attachment, text };
}
