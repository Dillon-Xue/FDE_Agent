import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Box, Paper, Stepper, Step, StepLabel, Button, Typography, CircularProgress, Snackbar, Alert } from '@mui/material';
import type { IndustryId, ProjectOverview, Attachment } from '../../types';
import { getIndustryPack, AUTO_SENSITIVE } from '../../data/industryPacks';
import { createProjectFromInputAiEnhanced, generateProjectDocs, type NewProjectInput } from '../../data/planGenerator';
import { useProjectStore } from '../../store/useProjectStore';
import { useAiModelStore } from '../../store/useAiModelStore';
import { useSopStore } from '../../store/useSopStore';
import { useTemplateSetStore } from '../../store/useTemplateSetStore';
import { getAssoc } from '../../services/industryAssocService';
import { IndustryPicker } from '../../components/wizard/IndustryPicker';
import { OverviewForm } from '../../components/wizard/OverviewForm';
import { ImportDropzone } from '../../components/wizard/ImportDropzone';
import { resolveAiMode } from '../../data/planGenerator';

function emptyOverview(): ProjectOverview {
  return {
    client: '',
    industryName: '',
    period: { start: '', end: '' },
    budget: '',
    cost: '',
    customerNeeds: '',
    customerPainPoints: '',
    transformGoals: '',
    integrationSystems: '',
    customerTools: '',
    overview: '',
  };
}

function computeWeeks(period: { start: string; end: string }): number {
  if (!period.start || !period.end) return 8;
  const a = new Date(period.start).getTime();
  const b = new Date(period.end).getTime();
  if (Number.isNaN(a) || Number.isNaN(b) || b <= a) return 8;
  return Math.max(1, Math.round((b - a) / (7 * 86400000)));
}

/** 新建项目向导（多步：选行业 → 填概述+导入 → 确认生成）。interaction-spec §4.2-4.4。 */
export function NewProjectWizard() {
  const navigate = useNavigate();
  const addProject = useProjectStore((s) => s.addProject);
  const saveAttachment = useProjectStore((s) => s.saveAttachment);

  const [activeStep, setActiveStep] = useState(0);
  const [industryId, setIndustryId] = useState<IndustryId>('medical');
  const [overview, setOverview] = useState<ProjectOverview>(emptyOverview());
  const [userSensitive, setUserSensitive] = useState(false);
  const [attachment, setAttachment] = useState<Attachment | null>(null);
  const [generating, setGenerating] = useState(false);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  const pack = getIndustryPack(industryId);
  const autoSensitive = AUTO_SENSITIVE.includes(industryId);
  const sensitive = autoSensitive || userSensitive;
  const aiMode = resolveAiMode(sensitive);

  // v1.2.0：当前行业绑定的关联摘要（用于确认页，可在「行业」页修改）。
  const assoc = getAssoc(industryId);
  const assocSummary: Array<{ label: string; name: string | null }> = [
    { label: 'AI 模型', name: assoc.modelId ? (useAiModelStore.getState().aiModels.find((m) => m.id === assoc.modelId)?.name ?? assoc.modelId) : null },
    { label: 'SOP', name: assoc.sopId ? (useSopStore.getState().sops.find((s) => s.id === assoc.sopId)?.title ?? assoc.sopId) : null },
    { label: '模板集', name: assoc.templateSetId ? (useTemplateSetStore.getState().templateSets.find((t) => t.id === assoc.templateSetId)?.name ?? assoc.templateSetId) : null },
  ];

  const requiredOk =
    overview.client.trim() &&
    overview.customerNeeds.trim() &&
    overview.customerPainPoints.trim() &&
    overview.transformGoals.trim() &&
    overview.overview.trim() &&
    overview.period.start &&
    overview.period.end;

  const handleGenerate = async () => {
    setGenerating(true);
    setError('');
    setToast('正在结合行业知识库、SOP、模板和项目信息生成计划与文档…');
    try {
      const input: NewProjectInput = {
        industryId,
        industryName: pack.name,
        sensitive,
        totalWeeks: computeWeeks(overview.period),
        overview: { ...overview, industryName: pack.name },
      };
      const project = await createProjectFromInputAiEnhanced(input);
      const attachments = attachment ? [{ ...attachment, projectId: project.projectId }] : [];
      const docs = await generateProjectDocs(project, attachments);
      await addProject(project, docs);
      if (attachment) await saveAttachment({ ...attachment, projectId: project.projectId });
      setToast('');
      navigate(`/projects/${project.projectId}`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error('[Wizard] 生成失败', e);
      setError(`项目生成失败：${msg}`);
      setToast('');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <Box>
      <Link to="/dashboard" style={{ textDecoration: 'none' }}>
        <Button sx={{ mb: 1, color: '#64748B', textTransform: 'none' }}>← 返回工作台</Button>
      </Link>
      <Typography variant="h6" sx={{ mb: 2 }}>新建项目</Typography>
      <Stepper activeStep={activeStep} sx={{ mb: 3 }}>
        <Step><StepLabel>选行业</StepLabel></Step>
        <Step><StepLabel>填项目概述</StepLabel></Step>
        <Step><StepLabel>确认生成</StepLabel></Step>
      </Stepper>

      <Paper sx={{ p: 3 }}>
        {activeStep === 0 && <IndustryPicker selected={industryId} onSelect={setIndustryId} />}

        {activeStep === 1 && (
          <Box>
            <OverviewForm
              overview={overview}
              onChange={setOverview}
              sensitive={sensitive}
              autoSensitive={autoSensitive}
              onSensitiveChange={setUserSensitive}
            />
            <Box sx={{ mt: 3 }}>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>或：拖入文件自动识别导入</Typography>
              <ImportDropzone
                industryId={industryId}
                sensitive={sensitive}
                onImported={(res) => {
                  setOverview((prev) => ({ ...prev, ...res.fields, period: res.fields.period ?? prev.period }));
                  setAttachment(res.attachment);
                  setToast('已解析并回填输入框');
                }}
              />
            </Box>
          </Box>
        )}

        {activeStep === 2 && (
          <Box>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>确认项目档案</Typography>
            <Paper variant="outlined" sx={{ p: 2, background: '#F8FAFC' }}>
              <Typography variant="body2">行业：{pack.name}（{pack.depth === 'deep' ? '深' : '基础'}）</Typography>
              <Typography variant="body2">客户：{overview.client || '—'}</Typography>
              <Typography variant="body2">周期：{overview.period.start} ~ {overview.period.end}</Typography>
              <Typography variant="body2">预算：{overview.budget || '—'} · 成本：{overview.cost || '—'}</Typography>
              <Typography variant="body2">敏感：{sensitive ? '是（强制本地）' : '否'} · AI 模式：{aiMode}</Typography>
              <Typography variant="body2">需求：{overview.customerNeeds || '—'}</Typography>
              {attachment && <Typography variant="caption" color="text.secondary">已导入附件：{attachment.originalName}</Typography>}
              <Typography variant="subtitle2" sx={{ mt: 1.5, mb: 0.5 }}>行业关联（创建时快照，用于后续变更比对）</Typography>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                {assocSummary.map((a) => (
                  <Typography key={a.label} variant="body2" sx={{ mr: 2 }}>
                    {a.label}：<b>{a.name ?? '未关联'}</b>
                  </Typography>
                ))}
              </Box>
            </Paper>
          </Box>
        )}
      </Paper>

      <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 3 }}>
        <Button disabled={activeStep === 0} onClick={() => setActiveStep((s) => s - 1)}>上一步</Button>
        {activeStep < 2 ? (
          <Button variant="contained" disabled={activeStep === 1 && !requiredOk} onClick={() => setActiveStep((s) => s + 1)}>
            下一步
          </Button>
        ) : (
          <Button variant="contained" disabled={generating} onClick={handleGenerate} startIcon={generating ? <CircularProgress size={16} color="inherit" /> : null}>
            {generating ? '本地生成中…' : '生成 7 阶段计划 + 交付物文档 →'}
          </Button>
        )}
      </Box>

      {error && (
        <Alert severity="error" sx={{ mt: 2 }} onClose={() => setError('')}>
          {error}
        </Alert>
      )}
      <Snackbar open={!!toast} autoHideDuration={1500} onClose={() => setToast('')} message={toast} />
    </Box>
  );
}
