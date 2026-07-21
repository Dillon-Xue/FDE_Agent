// ============================================================================
// TemplateManagerPage —— 模板管理主页（v1.1.0 + v1.2.0 模板集模块 B）
// 左侧「模板集」树 + 右侧成员：列表展示内置 17 模板（只读，永不修改），
// 用户覆盖显示徽标；单模板「可视化编辑 / docx 替换 / 还原」；「一键还原全部」；
// 支持 ?industry= 过滤到该行业关联的模板集（模块 E）。
// ============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Box,
  Typography,
  Paper,
  Grid,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  MenuItem,
  Button,
  Stack,
  InputAdornment,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Divider,
  Tooltip,
  FormControlLabel,
  Checkbox,
  Alert,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import RestoreIcon from '@mui/icons-material/Restore';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import EditNoteIcon from '@mui/icons-material/EditNote';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import VerifiedUserIcon from '@mui/icons-material/VerifiedUser';
import ClearIcon from '@mui/icons-material/ClearAll';
import { TEMPLATES } from '../../data/templates';
import { routes } from '../../routes';
import { useTemplateStore } from '../../store/useTemplateStore';
import { useTemplateSetStore } from '../../store/useTemplateSetStore';
import { TemplateSetTree } from '../../components/template/TemplateSetTree';
import { useIndustryFilter } from '../../hooks/useIndustryFilter';
import { getAssoc } from '../../services/industryAssocService';
import { INDUSTRY_LABELS } from '../../data/industryPacks';
import type { DocFormat } from '../../types/template';

/**
 * 将阶段数组格式化为紧凑文案：
 *   [1]        → 「阶段1」
 *   [1,2,3]    → 「阶段1-3」
 *   [1,2,4]    → 「阶段1-2、阶段4」
 * @param stages 阶段编号数组（1-7）。
 * @returns 人类可读的阶段范围字符串。
 */
function formatStages(stages: number[]): string {
  if (stages.length === 0) return '—';
  const sorted = [...stages].sort((a, b) => a - b);
  const ranges: string[] = [];
  let start = sorted[0];
  let prev = sorted[0];
  const flush = (): void => {
    ranges.push(start === prev ? `阶段${start}` : `阶段${start}-${prev}`);
  };
  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i] === prev + 1) {
      prev = sorted[i];
    } else {
      flush();
      start = sorted[i];
      prev = sorted[i];
    }
  }
  flush();
  return ranges.join('、');
}

/** 模板管理主页。 */
export function TemplateManagerPage() {
  const navigate = useNavigate();
  const userTemplates = useTemplateStore((s) => s.userTemplates);
  const hydrate = useTemplateStore((s) => s.hydrate);
  const deleteUserTemplate = useTemplateStore((s) => s.deleteUserTemplate);
  const resetAll = useTemplateStore((s) => s.resetAll);

  const templateSets = useTemplateSetStore((s) => s.templateSets);
  const saveTemplateSet = useTemplateSetStore((s) => s.saveTemplateSet);
  const deleteTemplateSet = useTemplateSetStore((s) => s.deleteTemplateSet);

  const industryFilter = useIndustryFilter();
  const [, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState('');
  const [format, setFormat] = useState<DocFormat | 'all'>('all');
  const [stage, setStage] = useState<number | 'all'>('all');

  const [selectedSetId, setSelectedSetId] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newMembers, setNewMembers] = useState<Set<string>>(new Set(TEMPLATES.map((t) => t.templateId)));

  const [confirmSingle, setConfirmSingle] = useState<string | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);
  const [confirmDeleteSet, setConfirmDeleteSet] = useState<string | null>(null);

  useEffect(() => {
    if (!useTemplateStore.getState().loaded) hydrate();
    if (!useTemplateSetStore.getState().loaded) useTemplateSetStore.getState().hydrate();
  }, [hydrate]);

  // ?industry= 时，自动选中该行业关联的模板集
  useEffect(() => {
    if (industryFilter) {
      const assoc = getAssoc(industryFilter);
      if (assoc.templateSetId) setSelectedSetId(assoc.templateSetId);
    }
  }, [industryFilter, templateSets]);

  const overrideSet = useMemo(() => new Set(userTemplates.map((t) => t.templateId)), [userTemplates]);
  const memberSet = useMemo(
    () => new Set(templateSets.find((ts) => ts.id === selectedSetId)?.templateIds ?? []),
    [templateSets, selectedSetId],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return TEMPLATES.filter((t) => {
      if (format !== 'all' && t.format !== format) return false;
      if (stage !== 'all' && !t.stages.includes(stage)) return false;
      if (q && !t.name.toLowerCase().includes(q) && !t.templateId.includes(q)) return false;
      return true;
    });
  }, [search, format, stage]);

  const stageOptions = useMemo(() => {
    const set = new Set<number>();
    TEMPLATES.forEach((t) => t.stages.forEach((s) => set.add(s)));
    return Array.from(set).sort((a, b) => a - b);
  }, []);

  const clearIndustryFilter = () => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('industry');
      return next;
    });
  };

  const openNew = () => {
    setNewName('');
    setNewMembers(new Set(TEMPLATES.map((t) => t.templateId)));
    setNewOpen(true);
  };

  const commitNew = async () => {
    const name = newName.trim() || `模板集-${Date.now().toString(36).slice(-4)}`;
    const id = `tplset-${Date.now().toString(36)}`;
    await saveTemplateSet({
      id,
      name,
      templateIds: TEMPLATES.filter((t) => newMembers.has(t.templateId)).map((t) => t.templateId),
      industryIds: [],
    });
    setNewOpen(false);
    setSelectedSetId(id);
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2, flexWrap: 'wrap' }}>
        <Typography variant="h6">模板管理</Typography>
        <Chip size="small" label={`内置 ${TEMPLATES.length} 个（只读）`} variant="outlined" />
        <Chip size="small" label={`已覆盖 ${overrideSet.size} 个`} color="secondary" variant="outlined" />
        <Box sx={{ flex: 1 }} />
        <Button
          color="warning"
          variant="outlined"
          startIcon={<RestartAltIcon />}
          disabled={overrideSet.size === 0}
          onClick={() => setConfirmAll(true)}
        >
          一键还原全部
        </Button>
      </Box>

      {industryFilter && (
        <Alert
          severity="info"
          sx={{ mb: 2 }}
          action={
            <Button color="inherit" size="small" startIcon={<ClearIcon />} onClick={clearIndustryFilter}>
              清除过滤
            </Button>
          }
        >
          已按行业「{INDUSTRY_LABELS[industryFilter] ?? industryFilter}」过滤（仅展示其关联模板集的成员）
        </Alert>
      )}

      <Grid container spacing={2}>
        {/* 左侧：模板集树 */}
        <Grid item xs={12} md={3}>
          <Paper variant="outlined" sx={{ p: 1.5 }}>
            <TemplateSetTree
              selectedSetId={selectedSetId}
              onSelect={setSelectedSetId}
              onNew={openNew}
              onDelete={(id) => setConfirmDeleteSet(id)}
            />
          </Paper>
        </Grid>

        {/* 右侧：成员模板 */}
        <Grid item xs={12} md={9}>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            内置 17 个 SOP 模板为系统基线，不可修改；你的自定义覆盖仅保存在本地（userTemplates）。
            {selectedSetId ? `当前模板集含 ${memberSet.size} 个成员（已高亮）。` : '选择左侧模板集可查看其成员。'}
          </Typography>

          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mb: 2 }}>
            <TextField
              size="small"
              placeholder="搜索模板名称 / 编号…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              InputProps={{ startAdornment: (<InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment>) }}
              sx={{ flex: 1, maxWidth: 360 }}
            />
            <TextField select size="small" label="格式" value={format} onChange={(e) => setFormat(e.target.value as DocFormat | 'all')} sx={{ width: 140 }}>
              <MenuItem value="all">全部</MenuItem>
              <MenuItem value="docx">docx</MenuItem>
              <MenuItem value="xlsx">xlsx</MenuItem>
              <MenuItem value="pptx">pptx</MenuItem>
            </TextField>
            <TextField select size="small" label="阶段" value={stage} onChange={(e) => setStage(e.target.value === 'all' ? 'all' : Number(e.target.value))} sx={{ width: 140 }}>
              <MenuItem value="all">全部</MenuItem>
              {stageOptions.map((s) => (<MenuItem key={s} value={s}>阶段 {s}</MenuItem>))}
            </TextField>
          </Stack>

          {filtered.length === 0 ? (
            <Paper sx={{ p: 4, textAlign: 'center' }}>
              <Typography variant="body2" color="text.secondary">没有匹配的模板。</Typography>
            </Paper>
          ) : (
            <TableContainer component={Paper} variant="outlined">
              <Table size="small" aria-label="模板列表">
                <TableHead>
                  <TableRow>
                    <TableCell>模板名称</TableCell>
                    <TableCell>编号</TableCell>
                    <TableCell>格式</TableCell>
                    <TableCell>阶段</TableCell>
                    <TableCell>状态</TableCell>
                    <TableCell align="right">操作</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filtered.map((t) => {
                    const overridden = overrideSet.has(t.templateId);
                    const isMember = memberSet.has(t.templateId);
                    return (
                      <TableRow
                        key={t.templateId}
                        hover
                        sx={
                          isMember
                            ? { bgcolor: 'action.selected', '&:hover': { bgcolor: 'action.hover' } }
                            : { '&:hover': { bgcolor: 'action.hover' } }
                        }
                      >
                        <TableCell
                          sx={{
                            fontWeight: 700,
                            borderLeft: isMember ? '3px solid' : undefined,
                            borderColor: 'primary.main',
                          }}
                        >
                          {t.name}
                        </TableCell>
                        <TableCell sx={{ fontFamily: 'monospace', color: 'text.secondary', whiteSpace: 'nowrap' }}>
                          #{t.templateId}
                        </TableCell>
                        <TableCell>
                          <Chip size="small" label={t.format} variant="outlined" />
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatStages(t.stages)}</TableCell>
                        <TableCell>
                          <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap', gap: 0.5 }}>
                            {overridden ? (
                              <Chip size="small" icon={<VerifiedUserIcon />} label="已覆盖" color="secondary" variant="outlined" />
                            ) : (
                              <Chip size="small" label="内置" variant="outlined" />
                            )}
                            {isMember && <Chip size="small" label="本集" color="primary" variant="outlined" />}
                          </Stack>
                        </TableCell>
                        <TableCell align="right">
                          <Stack direction="row" spacing={0.5} justifyContent="flex-end" sx={{ flexWrap: 'wrap', gap: 0.5 }}>
                            <Button size="small" variant="outlined" startIcon={<EditNoteIcon />} onClick={() => navigate(routes.settingsTemplateEdit(t.templateId))}>
                              可视化编辑
                            </Button>
                            <Button size="small" variant="outlined" startIcon={<SwapHorizIcon />} onClick={() => navigate(routes.settingsTemplateReplace(t.templateId))}>
                              docx 替换
                            </Button>
                            {overridden && (
                              <Tooltip title="还原为内置模板">
                                <Button size="small" color="warning" variant="outlined" startIcon={<RestoreIcon />} onClick={() => setConfirmSingle(t.templateId)}>
                                  还原
                                </Button>
                              </Tooltip>
                            )}
                          </Stack>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Grid>
      </Grid>

      {/* 新建模板集对话框 */}
      <Dialog open={newOpen} onClose={() => setNewOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>新建模板集</DialogTitle>
        <DialogContent dividers>
          <TextField
            fullWidth
            size="small"
            label="模板集名称"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            sx={{ mb: 2 }}
          />
          <Typography variant="subtitle2" gutterBottom>选择成员模板（共 17）</Typography>
          <Stack spacing={0.5}>
            {TEMPLATES.map((t) => (
              <FormControlLabel
                key={t.templateId}
                control={
                  <Checkbox
                    checked={newMembers.has(t.templateId)}
                    onChange={(e) => {
                      const next = new Set(newMembers);
                      if (e.target.checked) next.add(t.templateId);
                      else next.delete(t.templateId);
                      setNewMembers(next);
                    }}
                  />
                }
                label={`${t.name}（${t.templateId}）`}
              />
            ))}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setNewOpen(false)}>取消</Button>
          <Button variant="contained" onClick={commitNew}>创建</Button>
        </DialogActions>
      </Dialog>

      {/* 单模板还原确认 */}
      <Dialog open={!!confirmSingle} onClose={() => setConfirmSingle(null)}>
        <DialogTitle>还原模板</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            确认将 <b>{confirmSingle}</b> 还原为内置基线？你的自定义覆盖将被删除，已生成的文档不受影响。
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmSingle(null)}>取消</Button>
          <Button
            color="warning"
            variant="contained"
            onClick={async () => {
              if (confirmSingle) await deleteUserTemplate(confirmSingle);
              setConfirmSingle(null);
            }}
          >
            还原
          </Button>
        </DialogActions>
      </Dialog>

      {/* 删除模板集确认 */}
      <Dialog open={!!confirmDeleteSet} onClose={() => setConfirmDeleteSet(null)}>
        <DialogTitle>删除模板集</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            确认删除模板集 <b>{confirmDeleteSet}</b>？该操作仅删除集合，不影响内置模板与已生成文档。
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmDeleteSet(null)}>取消</Button>
          <Button
            color="warning"
            variant="contained"
            onClick={async () => {
              if (confirmDeleteSet) {
                await deleteTemplateSet(confirmDeleteSet);
                if (selectedSetId === confirmDeleteSet) setSelectedSetId(null);
              }
              setConfirmDeleteSet(null);
            }}
          >
            删除
          </Button>
        </DialogActions>
      </Dialog>

      {/* 全部还原确认 */}
      <Dialog open={confirmAll} onClose={() => setConfirmAll(false)}>
        <DialogTitle>一键还原全部模板</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            确认删除全部 {overrideSet.size} 个自定义覆盖，还原为内置基线？已生成的文档不受影响。
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmAll(false)}>取消</Button>
          <Button
            color="warning"
            variant="contained"
            onClick={async () => {
              await resetAll();
              setConfirmAll(false);
            }}
          >
            全部还原
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
