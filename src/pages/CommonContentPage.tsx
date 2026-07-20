// ============================================================================
// 项目级通用内容（REQ 3 —— 单一维护源）
// 所有阶段共享引用此处，不重复维护。展示并编辑全部 6+ 类内容。
// 兼容旧持久化项目：缺字段时以 ?? [] 兜底，避免运行时崩溃。
// ============================================================================

import React from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  Box,
  Typography,
  Button,
  Paper,
  List,
  ListItem,
  ListItemSecondaryAction,
  IconButton,
  TextField,
  Chip,
  Select,
  MenuItem,
  FormControl,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import NoteIcon from '@mui/icons-material/Note';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import BlockIcon from '@mui/icons-material/Block';
import ArchitectureIcon from '@mui/icons-material/Architecture';
import CampaignIcon from '@mui/icons-material/Campaign';
import DangerousIcon from '@mui/icons-material/Dangerous';
import HubIcon from '@mui/icons-material/Hub';
import type { CommonContent, CommonItem, RiskLevel } from '../types';
import { useProjectStore } from '../store/useProjectStore';
import { routes } from '../routes';

const RISK_LEVELS: RiskLevel[] = ['高', '中', '低'];

/** 兜底空通用内容（旧项目缺字段时按值缺失兜底）。 */
function safeCommon(c: CommonContent | undefined): Required<CommonContent> {
  return {
    aiEntryPoints: c?.aiEntryPoints ?? [],
    riskPoints: c?.riskPoints ?? [],
    industryPainPoints: c?.industryPainPoints ?? [],
    notes: c?.notes ?? [],
    aiLimitations: c?.aiLimitations ?? [],
    archHints: c?.archHints ?? [],
    reportPoints: c?.reportPoints ?? [],
  };
}

/** 卡片容器（标题 + 图标 + 内容）。 */
function CategorySection({
  title,
  icon,
  color,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  color?: string;
  children: React.ReactNode;
}) {
  return (
    <Paper sx={{ p: 2, mb: 2 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
        {icon}
        <Typography variant="subtitle2" sx={{ fontWeight: 700, color: color ?? '#0F172A' }}>
          {title}
        </Typography>
      </Box>
      {children}
    </Paper>
  );
}

/** 字符串数组编辑器（注意事项/AI受限点/架构提示/客户汇报要点）。 */
function StringList({
  items,
  onUpdate,
  onAdd,
  onRemove,
}: {
  items: string[];
  onUpdate: (idx: number, value: string) => void;
  onAdd: () => void;
  onRemove: (idx: number) => void;
}) {
  return (
    <>
      <List dense disablePadding>
        {items.map((v, idx) => (
          <ListItem
            key={idx}
            disableGutters
            alignItems="center"
            secondaryAction={
              <IconButton size="small" onClick={() => onRemove(idx)}>
                <DeleteIcon fontSize="small" />
              </IconButton>
            }
          >
            <TextField
              value={v}
              size="small"
              variant="standard"
              fullWidth
              placeholder="输入内容"
              onChange={(e) => onUpdate(idx, e.target.value)}
            />
          </ListItem>
        ))}
      </List>
      <Button size="small" startIcon={<AddIcon />} onClick={onAdd}>
        新增
      </Button>
    </>
  );
}

/** 项目级通用内容编辑页。 */
export function CommonContentPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const projects = useProjectStore((s) => s.projects);
  const updateProject = useProjectStore((s) => s.updateProject);
  const project = projects.find((p) => p.projectId === id);

  if (!project) {
    return (
      <Paper sx={{ p: 4, textAlign: 'center' }}>
        <Typography sx={{ mb: 2 }}>未找到该项目</Typography>
        <Button variant="contained" onClick={() => navigate(routes.dashboard)}>
          返回工作台
        </Button>
      </Paper>
    );
  }

  const common = safeCommon(project.common);

  /** 持久化到 project.common（保留其他字段）。 */
  const save = (patch: Partial<CommonContent>) => {
    updateProject(project.projectId, { ...project, common: { ...common, ...patch } });
  };

  // ---- CommonItem 类（aiEntryPoints / riskPoints / industryPainPoints） ----
  const updateItem = (
    cat: 'aiEntryPoints' | 'riskPoints' | 'industryPainPoints',
    cid: string,
    patch: Partial<CommonItem>,
  ) => {
    save({ [cat]: (common[cat] ?? []).map((i) => (i.id === cid ? { ...i, ...patch } : i)) } as Partial<CommonContent>);
  };
  const addItem = (cat: 'aiEntryPoints' | 'riskPoints' | 'industryPainPoints') => {
    const title = window.prompt('新增条目标题');
    if (!title) return;
    const item: CommonItem = { id: `c-${Date.now().toString(36)}`, title };
    save({ [cat]: [...(common[cat] ?? []), item] } as Partial<CommonContent>);
  };
  const removeItem = (cat: 'aiEntryPoints' | 'riskPoints' | 'industryPainPoints', cid: string) => {
    save({ [cat]: (common[cat] ?? []).filter((i) => i.id !== cid) } as Partial<CommonContent>);
  };

  // ---- 字符串类（notes / aiLimitations / archHints / reportPoints） ----
  const updateString = (cat: 'notes' | 'aiLimitations' | 'archHints' | 'reportPoints', idx: number, value: string) => {
    const arr = common[cat] ?? [];
    save({ [cat]: arr.map((v, i) => (i === idx ? value : v)) } as Partial<CommonContent>);
  };
  const addString = (cat: 'notes' | 'aiLimitations' | 'archHints' | 'reportPoints') => {
    save({ [cat]: [...(common[cat] ?? []), ''] } as Partial<CommonContent>);
  };
  const removeString = (cat: 'notes' | 'aiLimitations' | 'archHints' | 'reportPoints', idx: number) => {
    save({ [cat]: (common[cat] ?? []).filter((_, i) => i !== idx) } as Partial<CommonContent>);
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
        <Link to={routes.project(id)} style={{ textDecoration: 'none' }}>
          <Button startIcon={<ArrowBackIcon />} sx={{ color: '#64748B', textTransform: 'none' }}>
            返回项目
          </Button>
        </Link>
        <HubIcon color="primary" />
        <Typography variant="h6">项目通用内容</Typography>
        <Box sx={{ flex: 1 }} />
        <Chip icon={<HubIcon />} color="primary" label="单一维护源 · 各阶段共享引用" variant="outlined" />
      </Box>

      <Paper sx={{ p: 2, mb: 2, backgroundColor: '#EFF6FF', border: '1px solid #BFDBFE' }}>
        <Typography variant="body2" color="#1E3A8A">
          以下为整个项目共用的内容，所有阶段引用此处，不重复维护。
        </Typography>
      </Paper>

      <CategorySection title="AI 切入点" icon={<AutoAwesomeIcon />} color="#0EA5E9">
        <List dense disablePadding>
          {(common.aiEntryPoints ?? []).map((it) => (
            <ListItem
              key={it.id}
              disableGutters
              alignItems="center"
              secondaryAction={
                <IconButton size="small" onClick={() => removeItem('aiEntryPoints', it.id)}>
                  <DeleteIcon fontSize="small" />
                </IconButton>
              }
            >
              <TextField
                value={it.title}
                size="small"
                variant="standard"
                fullWidth
                onChange={(e) => updateItem('aiEntryPoints', it.id, { title: e.target.value })}
              />
            </ListItem>
          ))}
        </List>
        <Button size="small" startIcon={<AddIcon />} onClick={() => addItem('aiEntryPoints')}>
          新增
        </Button>
      </CategorySection>

      <CategorySection title="风险点" icon={<DangerousIcon />} color="#DC2626">
        <List dense disablePadding>
          {(common.riskPoints ?? []).map((it) => (
            <ListItem
              key={it.id}
              disableGutters
              alignItems="center"
              secondaryAction={
                <IconButton size="small" onClick={() => removeItem('riskPoints', it.id)}>
                  <DeleteIcon fontSize="small" />
                </IconButton>
              }
            >
              <Box sx={{ display: 'flex', gap: 1, width: '100%', alignItems: 'center' }}>
                <TextField
                  value={it.title}
                  size="small"
                  variant="standard"
                  sx={{ flex: 1 }}
                  onChange={(e) => updateItem('riskPoints', it.id, { title: e.target.value })}
                />
                <FormControl size="small" sx={{ minWidth: 90 }}>
                  <Select
                    value={it.level ?? '中'}
                    onChange={(e) => updateItem('riskPoints', it.id, { level: e.target.value as RiskLevel })}
                  >
                    {RISK_LEVELS.map((lv) => (
                      <MenuItem key={lv} value={lv}>
                        {lv}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Box>
            </ListItem>
          ))}
        </List>
        <Button size="small" startIcon={<AddIcon />} onClick={() => addItem('riskPoints')}>
          新增
        </Button>
      </CategorySection>

      <CategorySection title="行业痛点" icon={<DangerousIcon />} color="#DC2626">
        <List dense disablePadding>
          {(common.industryPainPoints ?? []).map((it) => (
            <ListItem
              key={it.id}
              disableGutters
              alignItems="center"
              secondaryAction={
                <IconButton size="small" onClick={() => removeItem('industryPainPoints', it.id)}>
                  <DeleteIcon fontSize="small" />
                </IconButton>
              }
            >
              <Box sx={{ display: 'flex', gap: 1, width: '100%', alignItems: 'center' }}>
                <TextField
                  value={it.title}
                  size="small"
                  variant="standard"
                  sx={{ flex: 2 }}
                  onChange={(e) => updateItem('industryPainPoints', it.id, { title: e.target.value })}
                />
                <TextField
                  value={it.quantified ?? ''}
                  size="small"
                  variant="standard"
                  placeholder="量化"
                  sx={{ flex: 1 }}
                  onChange={(e) => updateItem('industryPainPoints', it.id, { quantified: e.target.value })}
                />
              </Box>
            </ListItem>
          ))}
        </List>
        <Button size="small" startIcon={<AddIcon />} onClick={() => addItem('industryPainPoints')}>
          新增
        </Button>
      </CategorySection>

      <CategorySection title="注意事项" icon={<NoteIcon />} color="#F59E0B">
        <StringList
          items={common.notes ?? []}
          onUpdate={(i, v) => updateString('notes', i, v)}
          onAdd={() => addString('notes')}
          onRemove={(i) => removeString('notes', i)}
        />
      </CategorySection>

      <CategorySection title="AI 受限点" icon={<BlockIcon />} color="#64748B">
        <StringList
          items={common.aiLimitations ?? []}
          onUpdate={(i, v) => updateString('aiLimitations', i, v)}
          onAdd={() => addString('aiLimitations')}
          onRemove={(i) => removeString('aiLimitations', i)}
        />
      </CategorySection>

      <CategorySection title="架构提示" icon={<ArchitectureIcon />} color="#2563EB">
        <StringList
          items={common.archHints ?? []}
          onUpdate={(i, v) => updateString('archHints', i, v)}
          onAdd={() => addString('archHints')}
          onRemove={(i) => removeString('archHints', i)}
        />
      </CategorySection>

      <CategorySection title="客户汇报要点" icon={<CampaignIcon />} color="#16A34A">
        <StringList
          items={common.reportPoints ?? []}
          onUpdate={(i, v) => updateString('reportPoints', i, v)}
          onAdd={() => addString('reportPoints')}
          onRemove={(i) => removeString('reportPoints', i)}
        />
      </CategorySection>
    </Box>
  );
}
