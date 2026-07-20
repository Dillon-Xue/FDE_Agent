// ============================================================================
// TemplateManagerPage —— 模板管理主页（v1.1.0，模板管理）
// 列表展示内置 17 模板（只读，永不修改）；用户覆盖显示徽标；
// 支持搜索 / 格式筛选 / 阶段筛选；单模板「可视化编辑 / docx 替换 / 还原」，
// 以及「一键还原全部」（二次确认）。
// ============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Typography,
  Paper,
  Grid,
  Card,
  Chip,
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
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import RestoreIcon from '@mui/icons-material/Restore';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import EditNoteIcon from '@mui/icons-material/EditNote';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import VerifiedUserIcon from '@mui/icons-material/VerifiedUser';
import { TEMPLATES } from '../../data/templates';
import { routes } from '../../routes';
import { useTemplateStore } from '../../store/useTemplateStore';
import type { DocFormat } from '../../types/template';

/** 模板管理主页。 */
export function TemplateManagerPage() {
  const navigate = useNavigate();
  const userTemplates = useTemplateStore((s) => s.userTemplates);
  const hydrate = useTemplateStore((s) => s.hydrate);
  const deleteUserTemplate = useTemplateStore((s) => s.deleteUserTemplate);
  const resetAll = useTemplateStore((s) => s.resetAll);

  const [search, setSearch] = useState('');
  const [format, setFormat] = useState<DocFormat | 'all'>('all');
  const [stage, setStage] = useState<number | 'all'>('all');

  const [confirmSingle, setConfirmSingle] = useState<string | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);

  useEffect(() => {
    if (!useTemplateStore.getState().loaded) hydrate();
  }, [hydrate]);

  const overrideSet = useMemo(() => new Set(userTemplates.map((t) => t.templateId)), [userTemplates]);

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

      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        内置 17 个 SOP 模板为系统基线，不可修改；你的自定义覆盖仅保存在本地（userTemplates），编辑 / 替换 / 还原均不影响内置基线。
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
        <Grid container spacing={2}>
          {filtered.map((t) => {
            const overridden = overrideSet.has(t.templateId);
            return (
              <Grid item xs={12} sm={6} md={4} key={t.templateId}>
                <Card variant="outlined" sx={{ p: 2, height: '100%', display: 'flex', flexDirection: 'column' }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                    <Typography fontWeight={700}>{t.name}</Typography>
                    {overridden ? (
                      <Chip size="small" icon={<VerifiedUserIcon />} label="已覆盖" color="secondary" variant="outlined" />
                    ) : (
                      <Chip size="small" label="内置" variant="outlined" />
                    )}
                  </Box>
                  <Typography variant="caption" color="text.secondary">#{t.templateId}</Typography>
                  <Stack direction="row" spacing={0.5} sx={{ mt: 1, flexWrap: 'wrap', gap: 0.5 }}>
                    <Chip size="small" label={t.format} variant="outlined" />
                    {t.stages.map((s) => (<Chip key={s} size="small" label={`阶段${s}`} variant="outlined" />))}
                  </Stack>

                  <Box sx={{ display: 'flex', gap: 1, mt: 'auto', pt: 1.5, flexWrap: 'wrap' }}>
                    <Button size="small" variant="outlined" startIcon={<EditNoteIcon />} onClick={() => navigate(routes.settingsTemplateEdit(t.templateId))}>
                      可视化编辑
                    </Button>
                    <Button size="small" variant="outlined" startIcon={<SwapHorizIcon />} onClick={() => navigate(routes.settingsTemplateReplace(t.templateId))}>
                      docx 替换
                    </Button>
                    {overridden && (
                      <Tooltip title="还原为内置模板">
                        <Button size="small" color="warning" startIcon={<RestoreIcon />} onClick={() => setConfirmSingle(t.templateId)}>
                          还原
                        </Button>
                      </Tooltip>
                    )}
                  </Box>
                </Card>
              </Grid>
            );
          })}
        </Grid>
      )}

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
