// ============================================================================
// TemplateManagerPage —— 模板管理主页（v1.2.0，模块 B）
// 方案 3：左侧「模板集」树 + 右侧「模板详情」面板。
// 左侧树可展开模板集查看成员；右侧展示选中模板的元信息、大纲与操作。
// 支持 ?industry= 过滤到该行业关联的模板集（模块 E）。
// ============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Box,
  Typography,
  Paper,
  Chip,
  Button,
  Stack,
  TextField,
  MenuItem,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Tooltip,
  FormControlLabel,
  Checkbox,
  Alert,
  IconButton,
  List,
  ListItemButton,
  ListItemText,
  Collapse,
  Divider,
  Snackbar,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import RestoreIcon from '@mui/icons-material/Restore';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import EditNoteIcon from '@mui/icons-material/EditNote';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import ClearIcon from '@mui/icons-material/ClearAll';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import AddIcon from '@mui/icons-material/Add';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import FolderIcon from '@mui/icons-material/Folder';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import DescriptionIcon from '@mui/icons-material/Description';
import DeleteIcon from '@mui/icons-material/Delete';
import { TEMPLATES } from '../../data/templates';
import type { SopTemplate } from '../../data/templates';
import { routes } from '../../routes';
import { useTemplateStore } from '../../store/useTemplateStore';
import { useTemplateSetStore } from '../../store/useTemplateSetStore';
import { useProjectStore } from '../../store/useProjectStore';
import { useIndustryFilter } from '../../hooks/useIndustryFilter';
import { getAssoc } from '../../services/industryAssocService';
import { INDUSTRY_LABELS } from '../../data/industryPacks';
import type { DocFormat } from '../../types/template';
import { BatchTemplateImportDialog } from '../../components/template/BatchTemplateImportDialog';

/** 将阶段数组格式化为紧凑文案。 */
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

/** 提取 IR 顶层章节作为大纲预览。 */
function extractOutline(template: SopTemplate): string[] {
  return template.fallbackIr.sections
    .filter((s) => s.type === 'heading' || s.type === 'paragraph')
    .slice(0, 6)
    .map((s) => s.title);
}

const ALL_NODE_ID = 'all';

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

  const [selectedSetId, setSelectedSetId] = useState<string | null>(null);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set([ALL_NODE_ID]));

  const [newOpen, setNewOpen] = useState(false);
  const [batchImportOpen, setBatchImportOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newMembers, setNewMembers] = useState<Set<string>>(new Set(TEMPLATES.map((t) => t.templateId)));

  const [confirmSingle, setConfirmSingle] = useState<string | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);
  const [confirmDeleteSet, setConfirmDeleteSet] = useState<string | null>(null);
  const [deleteSetError, setDeleteSetError] = useState('');
  const listProjects = useProjectStore((s) => s.listProjects);

  useEffect(() => {
    if (!useTemplateStore.getState().loaded) hydrate();
    if (!useTemplateSetStore.getState().loaded) useTemplateSetStore.getState().hydrate();
  }, [hydrate]);

  // ?industry= 时，自动选中并展开该行业关联的模板集
  useEffect(() => {
    if (industryFilter) {
      const assoc = getAssoc(industryFilter);
      if (assoc.templateSetId) {
        setSelectedSetId(assoc.templateSetId);
        setExpanded((prev) => new Set([...prev, assoc.templateSetId!]));
      }
    }
  }, [industryFilter, templateSets]);

  const overrideSet = useMemo(() => new Set(userTemplates.map((t) => t.templateId)), [userTemplates]);

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return TEMPLATES.filter((t) => {
      if (format !== 'all' && t.format !== format) return false;
      if (q && !t.name.toLowerCase().includes(q) && !t.templateId.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [search, format]);

  const selectedTemplate = useMemo(
    () => TEMPLATES.find((t) => t.templateId === selectedTemplateId) ?? null,
    [selectedTemplateId],
  );

  const selectedSet = useMemo(
    () => templateSets.find((ts) => ts.id === selectedSetId) ?? null,
    [templateSets, selectedSetId],
  );

  const toggleExpanded = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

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
    setExpanded((prev) => new Set([...prev, id]));
  };

  const isMemberOfSelected = (templateId: string) =>
    !!selectedSet && selectedSet.templateIds.includes(templateId);

  /** 渲染单个模板树节点。 */
  const renderTemplateNode = (t: SopTemplate) => {
    const overridden = overrideSet.has(t.templateId);
    const isMember = isMemberOfSelected(t.templateId);
    const active = selectedTemplateId === t.templateId;
    return (
      <ListItemButton
        key={t.templateId}
        selected={active}
        onClick={() => setSelectedTemplateId(t.templateId)}
        sx={{ pl: 4, py: 0.5 }}
      >
        <DescriptionIcon fontSize="small" sx={{ mr: 1, color: active ? 'primary' : 'action' }} />
        <ListItemText
          primary={
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
              <Typography variant="body2" noWrap sx={{ fontWeight: active ? 600 : 400 }}>
                {t.name}
              </Typography>
              {overridden && <Chip size="small" label="已覆盖" color="secondary" variant="outlined" sx={{ height: 18, fontSize: 10 }} />}
              {isMember && <Chip size="small" label="本集" color="primary" variant="outlined" sx={{ height: 18, fontSize: 10 }} />}
            </Box>
          }
        />
      </ListItemButton>
    );
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* 顶部工具栏 */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2, flexWrap: 'wrap' }}>
        <Typography variant="h6">模板管理</Typography>
        <Chip size="small" label={`内置 ${TEMPLATES.length} 个（只读）`} variant="outlined" />
        <Chip size="small" label={`已覆盖 ${overrideSet.size} 个`} color="secondary" variant="outlined" />
        <Box sx={{ flex: 1 }} />
        <Button
          variant="outlined"
          size="small"
          startIcon={<UploadFileIcon />}
          onClick={() => setBatchImportOpen(true)}
        >
          批量导入
        </Button>
        <Button
          color="warning"
          variant="outlined"
          size="small"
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
          已按行业「{INDUSTRY_LABELS[industryFilter] ?? industryFilter}」过滤（已定位到其关联模板集）
        </Alert>
      )}

      <Box sx={{ display: 'flex', gap: 2, flex: 1, minHeight: 0 }}>
        {/* 左侧：可展开模板集树 */}
        <Paper variant="outlined" sx={{ width: 320, display: 'flex', flexDirection: 'column' }}>
          <Box sx={{ p: 1.5, borderBottom: 1, borderColor: 'divider' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
              <Typography variant="subtitle2" sx={{ flex: 1 }}>模板集（{templateSets.length}）</Typography>
              <Tooltip title="新建模板集">
                <IconButton size="small" onClick={openNew}><AddIcon fontSize="small" /></IconButton>
              </Tooltip>
            </Box>
            <TextField
              size="small"
              fullWidth
              placeholder="搜索模板…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              InputProps={{ startAdornment: (<SearchIcon fontSize="small" color="action" sx={{ mr: 0.5 }} />) }}
            />
          </Box>

          <Box sx={{ overflow: 'auto', flex: 1, p: 0.5 }}>
            <List dense disablePadding>
              {/* 全部模板节点 */}
              <ListItemButton
                selected={selectedSetId === null}
                onClick={() => {
                  setSelectedSetId(null);
                  toggleExpanded(ALL_NODE_ID);
                }}
                sx={{ py: 0.5 }}
              >
                <IconButton
                  size="small"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleExpanded(ALL_NODE_ID);
                  }}
                  sx={{ mr: 0.5 }}
                >
                  {expanded.has(ALL_NODE_ID) ? <ExpandMoreIcon fontSize="small" /> : <ChevronRightIcon fontSize="small" />}
                </IconButton>
                {expanded.has(ALL_NODE_ID) ? (
                  <FolderOpenIcon fontSize="small" sx={{ mr: 1, color: 'primary' }} />
                ) : (
                  <FolderIcon fontSize="small" sx={{ mr: 1, color: 'action' }} />
                )}
                <ListItemText primary="全部模板" secondary={`${filteredTemplates.length} 个`} />
              </ListItemButton>
              <Collapse in={expanded.has(ALL_NODE_ID)} timeout="auto" unmountOnExit>
                <List dense disablePadding>
                  {filteredTemplates.map(renderTemplateNode)}
                  {filteredTemplates.length === 0 && (
                    <Typography variant="caption" color="text.secondary" sx={{ pl: 4, py: 1, display: 'block' }}>
                      没有匹配的模板
                    </Typography>
                  )}
                </List>
              </Collapse>

              <Divider sx={{ my: 0.5 }} />

              {/* 各模板集节点 */}
              {templateSets.map((ts) => {
                const isExpanded = expanded.has(ts.id);
                const isSelected = selectedSetId === ts.id;
                const memberTemplates = filteredTemplates.filter((t) => ts.templateIds.includes(t.templateId));
                return (
                  <React.Fragment key={ts.id}>
                    <ListItemButton
                      selected={isSelected}
                      onClick={() => {
                        setSelectedSetId(ts.id);
                        toggleExpanded(ts.id);
                      }}
                      sx={{ py: 0.5 }}
                    >
                      <IconButton
                        size="small"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleExpanded(ts.id);
                        }}
                        sx={{ mr: 0.5 }}
                      >
                        {isExpanded ? <ExpandMoreIcon fontSize="small" /> : <ChevronRightIcon fontSize="small" />}
                      </IconButton>
                      {isExpanded ? (
                        <FolderOpenIcon fontSize="small" sx={{ mr: 1, color: isSelected ? 'primary' : 'action' }} />
                      ) : (
                        <FolderIcon fontSize="small" sx={{ mr: 1, color: isSelected ? 'primary' : 'action' }} />
                      )}
                      <ListItemText
                        primary={ts.name}
                        secondary={`${memberTemplates.length} 个模板`}
                        primaryTypographyProps={{ noWrap: true, fontWeight: isSelected ? 600 : 400 }}
                      />
                      <Tooltip title="删除模板集">
                            <IconButton
                              size="small"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeleteSetError('');
                                setConfirmDeleteSet(ts.id);
                              }}
                            >
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                    </ListItemButton>
                    <Collapse in={isExpanded} timeout="auto" unmountOnExit>
                      <List dense disablePadding>
                        {memberTemplates.map(renderTemplateNode)}
                        {memberTemplates.length === 0 && (
                          <Typography variant="caption" color="text.secondary" sx={{ pl: 4, py: 1, display: 'block' }}>
                            该模板集下没有匹配的模板
                          </Typography>
                        )}
                      </List>
                    </Collapse>
                  </React.Fragment>
                );
              })}
              {templateSets.length === 0 && (
                <Typography variant="caption" color="text.secondary" sx={{ pl: 2, py: 1, display: 'block' }}>
                  暂无模板集，点击右上角 + 新建
                </Typography>
              )}
            </List>
          </Box>
        </Paper>

        {/* 右侧：模板详情面板 */}
        <Paper variant="outlined" sx={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          {selectedTemplate ? (
            <>
              <Box sx={{ p: 2, borderBottom: 1, borderColor: 'divider' }}>
                <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, mb: 1 }}>
                  <DescriptionIcon fontSize="large" color="primary" />
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="h6" noWrap title={selectedTemplate.name}>
                      {selectedTemplate.name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {selectedTemplate.templateId}
                    </Typography>
                  </Box>
                </Box>
                <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
                  <Chip size="small" label={selectedTemplate.format.toUpperCase()} color="primary" variant="outlined" />
                  <Chip size="small" label={formatStages(selectedTemplate.stages)} variant="outlined" />
                  {overrideSet.has(selectedTemplate.templateId) && (
                    <Chip size="small" label="已覆盖" color="secondary" variant="outlined" />
                  )}
                  {isMemberOfSelected(selectedTemplate.templateId) && (
                    <Chip size="small" label={`属于「${selectedSet?.name ?? '当前模板集'}」`} color="info" variant="outlined" />
                  )}
                </Stack>
              </Box>

              <Box sx={{ flex: 1, overflow: 'auto', p: 2 }}>
                <Typography variant="subtitle2" gutterBottom>文档大纲</Typography>
                <Paper variant="outlined" sx={{ p: 1.5, mb: 2 }}>
                  {extractOutline(selectedTemplate).length > 0 ? (
                    <List dense disablePadding>
                      {extractOutline(selectedTemplate).map((title, idx) => (
                        <ListItemText
                          key={idx}
                          primary={`${idx + 1}. ${title}`}
                          primaryTypographyProps={{ variant: 'body2', color: 'text.secondary' }}
                          sx={{ py: 0.25 }}
                        />
                      ))}
                    </List>
                  ) : (
                    <Typography variant="body2" color="text.secondary">暂无大纲</Typography>
                  )}
                </Paper>

                <Typography variant="subtitle2" gutterBottom>格式筛选</Typography>
                <TextField
                  select
                  size="small"
                  label="格式"
                  value={format}
                  onChange={(e) => setFormat(e.target.value as DocFormat | 'all')}
                  sx={{ width: 140 }}
                >
                  <MenuItem value="all">全部</MenuItem>
                  <MenuItem value="docx">docx</MenuItem>
                  <MenuItem value="xlsx">xlsx</MenuItem>
                  <MenuItem value="pptx">pptx</MenuItem>
                </TextField>
              </Box>

              <Box sx={{ p: 2, borderTop: 1, borderColor: 'divider', display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={<SwapHorizIcon />}
                  onClick={() => navigate(routes.settingsTemplateReplace(selectedTemplate.templateId))}
                >
                  docx 替换
                </Button>
                {overrideSet.has(selectedTemplate.templateId) && (
                  <Button
                    color="warning"
                    variant="outlined"
                    size="small"
                    startIcon={<RestoreIcon />}
                    onClick={() => setConfirmSingle(selectedTemplate.templateId)}
                  >
                    还原
                  </Button>
                )}
                <Button
                  variant="contained"
                  size="small"
                  startIcon={<EditNoteIcon />}
                  onClick={() => navigate(routes.settingsTemplateEdit(selectedTemplate.templateId))}
                >
                  可视化编辑
                </Button>
              </Box>
            </>
          ) : (
            <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', p: 4, color: 'text.secondary' }}>
              <FolderOpenIcon sx={{ fontSize: 64, color: 'action.disabled', mb: 2 }} />
              <Typography variant="h6" gutterBottom>选择模板查看详情</Typography>
              <Typography variant="body2" textAlign="center">
                在左侧模板集中展开并选择一个模板，<br />即可在此处查看大纲、格式与操作。
              </Typography>
            </Box>
          )}
        </Paper>
      </Box>

      {/* 批量导入模板对话框 */}
      <BatchTemplateImportDialog
        open={batchImportOpen}
        onClose={() => setBatchImportOpen(false)}
      />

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
              if (!confirmDeleteSet) return;
              const projects = await listProjects();
              const active = projects.filter(
                (p) => p.boundTemplateSetId === confirmDeleteSet && p.status !== 'completed',
              );
              if (active.length > 0) {
                const setName = templateSets.find((ts) => ts.id === confirmDeleteSet)?.name ?? confirmDeleteSet;
                setDeleteSetError(
                  `「${setName}」已被 ${active.length} 个未结束项目引用，无法删除。请先将相关项目归档或删除。`,
                );
                setConfirmDeleteSet(null);
                return;
              }
              await deleteTemplateSet(confirmDeleteSet);
              if (selectedSetId === confirmDeleteSet) setSelectedSetId(null);
              setConfirmDeleteSet(null);
            }}
          >
            删除
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={!!deleteSetError} autoHideDuration={4000} onClose={() => setDeleteSetError('')}>
        <Alert severity="error" onClose={() => setDeleteSetError('')}>{deleteSetError}</Alert>
      </Snackbar>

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
