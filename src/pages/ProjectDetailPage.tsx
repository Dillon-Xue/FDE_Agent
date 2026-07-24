import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Box, Typography, Button, Chip, Paper, Grid, IconButton, Tooltip, LinearProgress, Divider, List, ListItem, ListItemText } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import LockIcon from '@mui/icons-material/Lock';
import AutorenewIcon from '@mui/icons-material/Autorenew';
import HistoryIcon from '@mui/icons-material/History';
import HubIcon from '@mui/icons-material/Hub';
import DownloadIcon from '@mui/icons-material/Download';
import DeleteIcon from '@mui/icons-material/Delete';
import AddIcon from '@mui/icons-material/Add';
import { useProjectStore } from '../store/useProjectStore';
import { StageFlow } from '../components/kanban/StageFlow';
import { StageCard } from '../components/kanban/StageCard';
import { PlanCard } from '../components/kanban/PlanCard';
import { ChangeBanner } from '../components/project/ChangeBanner';
import { RiskLight, AiModeChip, StatusBadge } from '../components/common';
import {
  overallRisk,
  projectStatus,
  milestonePercent,
  deviationCount,
  computeStageAudit,
} from '../data/planGenerator';
import { templatesForStage, getTemplate } from '../data/templates';
import { createProjectFromInput, generateProjectDocs, buildStageDoc, makeDocId, findIoNameById } from '../data/planGenerator';
import { analyzeDownstreamImpact } from '../data/downstreamAnalyzer';
import { DownstreamCheckDialog } from '../components/kanban/DownstreamCheckDialog';
import type { CommonContent, CommonItem, GeneratedDoc, StageIO, IOItem, Project, DownstreamImpact } from '../types';
import { exportProjectDocs } from '../services/export/Exporter';
import { parseUploadedFile } from '../services/doc/TemplateLoader';
import { routes } from '../routes';

/** 项目详情 = 阶段看板（7 步流 + 风险灯 + 里程碑 + 项目级通用内容）。 */
export function ProjectDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const projects = useProjectStore((s) => s.projects);
  const updateProject = useProjectStore((s) => s.updateProject);
  const softDelete = useProjectStore((s) => s.softDelete);
  const getDoc = useProjectStore((s) => s.getDoc);
  const saveDoc = useProjectStore((s) => s.saveDoc);

  const project = id ? projects.find((p) => p.projectId === id) : undefined;
  const regenerateProject = useProjectStore((s) => s.regenerateProject);
  const [expanded, setExpanded] = useState<number | null>(project ? project.currentStage : null);
  const [docs, setDocs] = useState<GeneratedDoc[]>([]);
  const [regenBusy, setRegenBusy] = useState(false);
  const [downstream, setDownstream] = useState<{ open: boolean; impacts: DownstreamImpact[]; confirmedOutputName: string }>({
    open: false,
    impacts: [],
    confirmedOutputName: '',
  });

  useEffect(() => {
    if (project) {
      useProjectStore.getState().loadDocs(project.projectId).then(setDocs);
      setExpanded(project.currentStage);
    }
  }, [project]);

  if (!project) {
    return (
      <Paper sx={{ p: 4, textAlign: 'center' }}>
        <Typography sx={{ mb: 2 }}>未找到该项目</Typography>
        <Button variant="contained" onClick={() => navigate('/dashboard')}>返回工作台</Button>
      </Paper>
    );
  }

  const risk = overallRisk(project);
  const status = project.status;
  const milestone = milestonePercent(project);
  const deviations = deviationCount(project);

  const updateStage = (stageIdx: number, patch: Partial<{ tasks: typeof project.stages[number]['tasks']; inputs: typeof project.stages[number]['inputs']; outputs: typeof project.stages[number]['outputs'] }>) => {
    const next = {
      ...project,
      stages: project.stages.map((s, i) => (i === stageIdx ? { ...s, ...patch } : s)),
    };
    updateProject(project.projectId, next);
  };

  const toggleTask = (stageIdx: number, taskId: string) => {
    const stages = project.stages.map((s, i) =>
      i === stageIdx ? { ...s, tasks: s.tasks.map((t) => (t.id === taskId ? { ...t, done: !t.done } : t)) } : s,
    );
    updateProject(project.projectId, { ...project, stages });
  };

  const changeIO = (stageIdx: number, io: StageIO) => {
    const stages = project.stages.map((s, i) => (i === stageIdx ? { ...s, inputs: io.inputs, outputs: io.outputs } : s));
    updateProject(project.projectId, { ...project, stages });
  };

  /** 回写某 IOItem 的 docId（标记为已在线编辑/已回传）。 */
  const setIoDocId = (ioItemId: string, docId: string) => {
    const stages = project.stages.map((s) => ({
      ...s,
      inputs: s.inputs.map((o) => (o.id === ioItemId ? { ...o, docId } : o)),
      outputs: s.outputs.map((o) => (o.id === ioItemId ? { ...o, docId } : o)),
    }));
    updateProject(project.projectId, { ...project, stages });
  };

  /** 在输入/输出物列表点击模板文档名 → 创建/复用 GeneratedDoc 并打开编辑器。
   *  docId 含 ioItemId，使共享同一模板（如 tpl-01 的「项目启动计划书/干系人清单/进场 Checklist」）
   *  的多个输入/输出项各自打开独立文档，而非互相覆盖、都跳到同一模板页。 */
  const handleOpenNew = async (templateId: string, ioItemId: string) => {
    const docId = makeDocId(project.projectId, templateId, ioItemId);
    const existing = await getDoc(docId);
    if (!existing) {
      const ioName = findIoNameById(project, ioItemId);
      const doc = await buildStageDoc(project, templateId, ioName, ioItemId);
      await saveDoc(doc);
    }
    setIoDocId(ioItemId, docId);
    navigate(routes.doc(project.projectId, docId));
  };

  /** 上传回传文件 → 解析为新 GeneratedDoc 归档并打开。 */
  const handleUploadFile = async (ioItemId: string, file: File) => {
    let stageNum = project.currentStage;
    let found: IOItem | undefined;
    for (const s of project.stages) {
      const hit = s.inputs.find((o) => o.id === ioItemId) ?? s.outputs.find((o) => o.id === ioItemId);
      if (hit) {
        found = hit;
        stageNum = s.stage;
        break;
      }
    }
    if (!found) return;
    const templateId = found.templateId ?? 'tpl-unknown';
    const tpl = getTemplate(templateId);
    const doc = await parseUploadedFile(file, {
      projectId: project.projectId,
      stage: stageNum,
      templateId,
      templateName: tpl?.name ?? found.name,
      ioName: found.name,
    });
    await saveDoc(doc);
    setIoDocId(ioItemId, doc.docId);
    navigate(routes.doc(project.projectId, doc.docId));
  };

  /** 确认某阶段输出物 → 扫描后续阶段，弹出下游文档核对结果。 */
  const handleConfirmOutput = (stageIdx: number, item: IOItem) => {
    const impacts = analyzeDownstreamImpact(stageIdx, item.name, project.stages);
    setDownstream({ open: true, impacts, confirmedOutputName: item.name });
  };

  const regenerate = async () => {
    setRegenBusy(true);
    try {
      // 经 projectRegenService：归档当前文档 → 重新生成计划与文档 → 按 docId 合并（保留用户已填）
      // → 更新 bound* 为当前行业关联。结果已落库，store 内 projects 同步刷新。
      await regenerateProject(project.projectId);
      const newDocs = await useProjectStore.getState().loadDocs(project.projectId);
      setDocs(newDocs);
      setExpanded(project.currentStage);
    } finally {
      setRegenBusy(false);
    }
  };

  /** 仅 aiEntryPoints / riskPoints / industryPainPoints 为 CommonItem[]，可在此速览区增删。 */
  type CommonItemCat = 'aiEntryPoints' | 'riskPoints' | 'industryPainPoints';

  const updateCommon = (patch: Partial<CommonContent>) => {
    updateProject(project.projectId, { ...project, common: { ...project.common, ...patch } });
  };

  const addCommon = (cat: CommonItemCat) => {
    const title = window.prompt('新增条目标题');
    if (!title) return;
    const item: CommonItem = { id: `c-${Date.now().toString(36)}`, title };
    updateCommon({ [cat]: [...(project.common[cat] ?? []), item] } as Partial<CommonContent>);
  };

  const removeCommon = (cat: CommonItemCat, cid: string) => {
    updateCommon({ [cat]: (project.common[cat] ?? []).filter((i) => i.id !== cid) } as Partial<CommonContent>);
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2, flexWrap: 'wrap' }}>
        <IconButton onClick={() => navigate('/dashboard')}><ArrowBackIcon /></IconButton>
        <Typography variant="h6">{project.name}</Typography>
        <Chip size="small" label={project.industryName} />
        {project.sensitive && <Tooltip title="敏感项目 · 强制本地"><Chip size="small" icon={<LockIcon fontSize="small" />} label="敏感" color="error" variant="outlined" /></Tooltip>}
        <AiModeChip mode={project.aiMode} />
        <Box sx={{ flex: 1 }} />
        <Button variant="outlined" startIcon={<HistoryIcon />} onClick={() => navigate(`/projects/${project.projectId}/versions`)}>需求版本</Button>
        <Button variant="outlined" startIcon={<HubIcon />} onClick={() => navigate(routes.common(project.projectId))}>项目通用内容</Button>
        <Button variant="outlined" startIcon={<DownloadIcon />} onClick={() => exportProjectDocs(project.name, docs)}>按项目导出</Button>
        <Button variant="outlined" startIcon={<AutorenewIcon />} onClick={regenerate} disabled={regenBusy}>
          {regenBusy ? '重新生成中…' : '重新生成计划'}
        </Button>
        <Button
          variant="outlined"
          color="error"
          startIcon={<DeleteIcon />}
          onClick={() => {
            if (window.confirm('确认删除该项目？关联文档将一并归档，项目可在工作台筛选中查看。')) {
              softDelete(project.projectId);
              navigate('/dashboard');
            }
          }}
        >
          删除项目
        </Button>
      </Box>

      <ChangeBanner project={project} onRegenerate={regenerate} busy={regenBusy} />

      <Paper sx={{ px: 2, py: 1, mb: 2, overflowX: 'auto' }}>
        <StageFlow current={project.currentStage} />
      </Paper>

      <Paper sx={{ p: 2, mb: 2, display: 'flex', gap: 3, alignItems: 'center', flexWrap: 'wrap' }}>
        <RiskLight level={risk} size={14} />
        <Box sx={{ flex: 1, minWidth: 200 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
            <Typography variant="caption" color="text.secondary">里程碑</Typography>
            <Typography variant="caption">{milestone}%</Typography>
          </Box>
          <LinearProgress variant="determinate" value={milestone} sx={{ height: 8, borderRadius: 4 }} />
        </Box>
        <Typography variant="body2">偏离：<b style={{ color: deviations ? '#DC2626' : '#16A34A' }}>{deviations}</b></Typography>
        <StatusBadge status={status} />
      </Paper>

      {/* 项目级通用内容（可增删改） */}
      <Paper sx={{ p: 2, mb: 2 }}>
        <Typography variant="subtitle2" sx={{ mb: 1 }}>项目级通用内容（速览，完整编辑见上方「项目通用内容」）</Typography>
        <Grid container spacing={2}>
          {(['aiEntryPoints', 'riskPoints', 'industryPainPoints'] as CommonItemCat[]).map((cat) => (
            <Grid item xs={12} md={4} key={cat}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Typography variant="caption" color="text.secondary">
                  {cat === 'aiEntryPoints' ? 'AI 切入点' : cat === 'riskPoints' ? '风险点' : '行业痛点'}（{project.common[cat].length}）
                </Typography>
                <IconButton size="small" onClick={() => addCommon(cat)}><AddIcon fontSize="small" /></IconButton>
              </Box>
              <List dense disablePadding>
                {project.common[cat].map((it: CommonItem) => (
                  <ListItem key={it.id} disableGutters secondaryAction={<IconButton size="small" onClick={() => removeCommon(cat, it.id)}><DeleteIcon fontSize="small" /></IconButton>}>
                    <ListItemText primary={it.title} primaryTypographyProps={{ variant: 'body2' }} />
                  </ListItem>
                ))}
              </List>
            </Grid>
          ))}
        </Grid>
      </Paper>

      <Grid container spacing={2}>
        {project.stages.map((stage, idx) => (
          <Grid item xs={12} key={stage.stage}>
            <StageCard
              stage={stage}
              currentStage={project.currentStage}
              expanded={expanded === stage.stage}
              onToggle={() => setExpanded(expanded === stage.stage ? null : stage.stage)}
              onOpen={() => navigate(`/projects/${project.projectId}/stage/${stage.stage}`)}
            />
            {expanded === stage.stage && (
              <Paper variant="outlined" sx={{ p: 2, borderTop: 'none' }}>
                <PlanCard stage={stage} projectId={project.projectId} onToggleTask={(taskId) => toggleTask(idx, taskId)} onChangeIO={(io) => changeIO(idx, io)} onOpenNew={handleOpenNew} onUploadFile={handleUploadFile} />
                <Divider sx={{ my: 2 }} />
                <Typography variant="subtitle2" sx={{ mb: 1 }}>阶段交付物文档</Typography>
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                  {templatesForStage(stage.stage).map((tpl) => {
                    const docId = `doc-${project.projectId}-${tpl.templateId}`;
                    const doc = docs.find((d) => d.docId === docId);
                    const labelText = doc ? tpl.name + '（' + Math.round(doc.completion * 100) + '%）' : tpl.name + '（未生成）';
                    return (
                      <Chip
                        key={tpl.templateId}
                        component={Link}
                        to={`/projects/${project.projectId}/doc/${docId}`}
                        clickable
                        label={labelText}
                        color={doc && doc.completion >= 0.6 ? 'success' : 'default'}
                        variant="outlined"
                        sx={{ textDecoration: 'none' }}
                      />
                    );
                  })}
                </Box>
              </Paper>
            )}
          </Grid>
        ))}
      </Grid>

      <DownstreamCheckDialog
        open={downstream.open}
        projectId={project.projectId}
        confirmedOutputName={downstream.confirmedOutputName}
        impacts={downstream.impacts}
        onClose={() => setDownstream((d) => ({ ...d, open: false }))}
      />
    </Box>
  );
}
