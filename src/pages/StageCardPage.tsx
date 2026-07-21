// ============================================================================
// 单阶段详情页（路由 /projects/:id/stage/:n）
// 复用 PlanCard（目标/任务/注意事项/AI切入/风险/架构/汇报 + 产入产出 + 通用内容）
// + 阶段交付物文档入口（跳转 DocEditorPage）。
// PRD §六 / interaction-spec §6。  // ============================================================================

import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Box, Typography, Button, Paper, Chip, Divider, CircularProgress } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import type { GeneratedDoc, StageIO, RiskItem, PlanCard as PlanCardType } from '../types';
import { useProjectStore } from '../store/useProjectStore';
import { StageFlow } from '../components/kanban/StageFlow';
import { PlanCard } from '../components/kanban/PlanCard';
import { RiskLight } from '../components/common';
import { templatesForStage } from '../data/templates';
import { routes } from '../routes';

/** 单阶段风险等级（沿用 StageCard 的判定）。 */
function stageRiskLevel(risks: RiskItem[]): 'green' | 'yellow' | 'red' {
  if (risks.some((r) => r.level === '高')) return 'red';
  if (risks.some((r) => r.level === '中')) return 'yellow';
  return 'green';
}

/** 单阶段详情页。 */
export function StageCardPage() {
  const { id = '', n = '1' } = useParams();
  const navigate = useNavigate();

  const projects = useProjectStore((s) => s.projects);
  const updateProject = useProjectStore((s) => s.updateProject);

  const [docs, setDocs] = useState<GeneratedDoc[]>([]);
  const [loading, setLoading] = useState(true);

  const project = projects.find((p) => p.projectId === id);
  const stageNum = Number(n);
  const stage: PlanCardType | undefined = project?.stages.find((s) => s.stage === stageNum);

  useEffect(() => {
    if (!project) {
      setLoading(false);
      return;
    }
    let active = true;
    useProjectStore.getState().loadDocs(project.projectId).then((d) => {
      if (!active) return;
      setDocs(d);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [project]);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!project || !stage) {
    return (
      <Paper sx={{ p: 4, textAlign: 'center' }}>
        <Typography sx={{ mb: 2 }}>未找到该项目或阶段</Typography>
        <Button variant="contained" onClick={() => navigate(routes.dashboard)}>
          返回工作台
        </Button>
      </Paper>
    );
  }

  /** 局部更新当前阶段字段（基于最新 store 快照，避免闭包陈旧）。 */
  const patchStage = (patch: Partial<PlanCardType>): void => {
    const p = useProjectStore.getState().getProject(id);
    if (!p) return;
    const next = {
      ...p,
      stages: p.stages.map((s) => (s.stage === stage.stage ? { ...s, ...patch } : s)),
    };
    void updateProject(id, next);
  };

  const toggleTask = (taskId: string): void => {
    patchStage({ tasks: stage.tasks.map((t) => (t.id === taskId ? { ...t, done: !t.done } : t)) });
  };

  const changeIO = (io: StageIO): void => {
    patchStage({ inputs: io.inputs, outputs: io.outputs });
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
        <Link to={routes.project(id)} style={{ textDecoration: 'none' }}>
          <Button startIcon={<ArrowBackIcon />} sx={{ color: '#64748B', textTransform: 'none' }}>
            返回项目
          </Button>
        </Link>
        <Typography variant="h6">{stage.name}</Typography>
        <Chip size="small" label={`阶段 ${stage.stage}/7`} />
        <RiskLight level={stageRiskLevel(stage.risks)} size={12} />
        <Box sx={{ flex: 1 }} />
      </Box>

      <Paper sx={{ px: 2, py: 1, mb: 2, overflowX: 'auto' }}>
        <StageFlow current={project.currentStage} />
      </Paper>

      <Paper variant="outlined" sx={{ p: 2 }}>
        <PlanCard stage={stage} projectId={project.projectId} onToggleTask={toggleTask} onChangeIO={changeIO} />
        <Divider sx={{ my: 2 }} />
        <Typography variant="subtitle2" sx={{ mb: 1 }}>
          阶段交付物文档
        </Typography>
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          {templatesForStage(stage.stage).map((tpl) => {
            const dId = `doc-${project.projectId}-${tpl.templateId}`;
            const d = docs.find((x) => x.docId === dId);
            const labelText = d ? tpl.name + '（' + Math.round(d.completion * 100) + '%）' : tpl.name + '（未生成）';
            return (
              <Chip
                key={tpl.templateId}
                component={Link}
                to={routes.doc(project.projectId, dId)}
                clickable
                label={labelText}
                color={d && d.completion >= 0.6 ? 'success' : 'default'}
                variant="outlined"
                sx={{ textDecoration: 'none' }}
              />
            );
          })}
        </Box>
      </Paper>
    </Box>
  );
}
