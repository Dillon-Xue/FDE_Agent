// ============================================================================
// 行业包查询 / 浏览页（REQ1，PRD §七）—— 路由 /industry-packs
// 功能：
//  ① 顶部搜索框（按 name / 合规 policies / 痛点 painPoints / AI 切入点 aiEntryPoints 模糊匹配）；
//  ② 网格展示行业包（内置 + 自定义），深/基础用 Chip 标签区分；
//  ③ 末尾「空白 + 号虚线卡片」→ 弹出创建自定义行业包 Dialog（名称/ID/简介/多文件资料）；
//  ④ 每个卡片「编辑资料」按钮 → 管理该包的资料（预览/下载/删除/追加/描述标签）；
//  ⑤ 点开看详情 Dialog：痛点列表、风险点、AI 切入点、内置 SOP 模板数、敏感强约束。
// 复用 listIndustryPacks() 与 IndustryPicker 的卡片 + 搜索思路，遵循最小变更原则。
// ============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Box,
  Typography,
  Chip,
  Paper,
  Grid,
  TextField,
  InputAdornment,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Divider,
  List,
  ListItem,
  ListItemText,
  Stack,
  Alert,
  IconButton,
  Tooltip,
  Snackbar,
  MenuItem,
  FormHelperText,
  FormControl,
  InputLabel,
  Select,
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import LockIcon from '@mui/icons-material/Lock';
import CategoryIcon from '@mui/icons-material/Category';
import AddIcon from '@mui/icons-material/Add';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import DownloadIcon from '@mui/icons-material/Download';
import DeleteIcon from '@mui/icons-material/Delete';
import VisibilityIcon from '@mui/icons-material/Visibility';
import DescriptionIcon from '@mui/icons-material/Description';
import AddLinkIcon from '@mui/icons-material/AddLink';
import { listIndustryPacks, AUTO_SENSITIVE, getPackMaterials } from '../data/industryPacks';
import { templatesForStage } from '../data/templates';
import { useIndustryStore } from '../store/useIndustryStore';
import { useProjectStore } from '../store/useProjectStore';
import { getAssoc, setAssoc } from '../services/industryAssocService';
import { useAiModelStore } from '../store/useAiModelStore';
import { useSopStore } from '../store/useSopStore';
import { useTemplateSetStore } from '../store/useTemplateSetStore';
import { IndustryAssocChips } from '../components/industry/IndustryAssocChips';
import { IndustryAssocEditor } from '../components/industry/IndustryAssocEditor';
import type { IndustryId, IndustryPack, PackMaterial } from '../types';

/** 该行业包内置 SOP 模板数：覆盖其阶段增强所涉及的全局 SOP 模板并集。 */
function sopTemplateCount(pack: IndustryPack): number {
  const ids = new Set<string>();
  for (const stageKey of Object.keys(pack.stageEnrichments)) {
    const stage = Number(stageKey);
    if (Number.isNaN(stage)) continue;
    for (const t of templatesForStage(stage)) ids.add(t.templateId);
  }
  return ids.size;
}

/** 该行业包增强的阶段数。 */
function enrichedStageCount(pack: IndustryPack): number {
  return Object.keys(pack.stageEnrichments).length;
}

/** 是否敏感强约束（医疗 / 金融自动敏感，强制本地）。 */
function isSensitive(pack: IndustryPack): boolean {
  return (AUTO_SENSITIVE as IndustryId[]).includes(pack.industryId);
}

/** 模糊搜索过滤（name / policies / painPoints / aiEntryPoints），并排除已删除的内置行业。 */
function filterPacks(query: string, hiddenIds: string[]): IndustryPack[] {
  const q = query.trim().toLowerCase();
  const list = listIndustryPacks().filter((p) => !hiddenIds.includes(p.industryId));
  if (!q) return list;
  return list.filter(
    (p) =>
      p.name.toLowerCase().includes(q) ||
      p.knowledge.policies.some((x) => x.toLowerCase().includes(q)) ||
      p.painPoints.some((x) => x.title.toLowerCase().includes(q)) ||
      p.aiEntryPoints.some((x) => x.title.toLowerCase().includes(q)),
  );
}

// ---------------------------------------------------------------------------
// 资料下载 / 预览
// ---------------------------------------------------------------------------

function downloadMaterial(m: PackMaterial): void {
  const blob = new Blob([m.data], { type: m.mime || 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = m.originalName;
  a.click();
  URL.revokeObjectURL(url);
}

function previewMaterial(m: PackMaterial): string | null {
  if (m.kind === 'txt') {
    try {
      return new TextDecoder().decode(new Uint8Array(m.data));
    } catch {
      return null;
    }
  }
  // 其他类型：新标签打开（浏览器原生预览 pdf/图片等）
  const blob = new Blob([m.data], { type: m.mime || 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank');
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return null;
}

const ACCEPT = '.docx,.xlsx,.pdf,.pptx,.txt,.zip';

// ---------------------------------------------------------------------------
// 行业包卡片网格 + 详情弹窗
// ---------------------------------------------------------------------------

export function IndustryPacksPage() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<IndustryPack | null>(null);
  const [materialPack, setMaterialPack] = useState<IndustryPack | null>(null);
  const [assocPack, setAssocPack] = useState<IndustryPack | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  // 订阅行业包 store：版本变更与隐藏 ID 变更都强制重渲染。
  const version = useIndustryStore((s) => s.version);
  const hiddenIndustryIds = useIndustryStore((s) => s.hiddenIndustryIds);

  const packs = useMemo(() => filterPacks(query, hiddenIndustryIds), [query, hiddenIndustryIds, version]);
  const templateSets = useTemplateSetStore((s) => s.templateSets);
  const aiModels = useAiModelStore((s) => s.aiModels);
  const sops = useSopStore((s) => s.sops);
  const deleteCustomPack = useIndustryStore((s) => s.deleteCustomPack);
  const hideIndustryId = useIndustryStore((s) => s.hideIndustryId);
  const listProjects = useProjectStore((s) => s.listProjects);
  const [deletePack, setDeletePack] = useState<IndustryPack | null>(null);
  const [deleteError, setDeleteError] = useState('');

  const resolveAssocName = (industryId: IndustryId) => {
    const assoc = getAssoc(industryId);
    return {
      model: assoc.modelId ? (aiModels.find((m) => m.id === assoc.modelId)?.name ?? assoc.modelId) : null,
      sop: assoc.sopId ? (sops.find((s) => s.id === assoc.sopId)?.title ?? assoc.sopId) : null,
      templateSet: assoc.templateSetId
        ? (templateSets.find((t) => t.id === assoc.templateSetId)?.name ?? assoc.templateSetId)
        : null,
      templateCount: assoc.templateSetId
        ? (templateSets.find((t) => t.id === assoc.templateSetId)?.templateIds.length ?? 0)
        : 0,
    };
  };

  const handleDeleteClick = async (pack: IndustryPack) => {
    setDeleteError('');
    const projects = await listProjects({ industry: pack.industryId });
    const active = projects.filter((p) => p.status !== 'completed');
    if (active.length > 0) {
      setDeleteError(
        `「${pack.name}」存在 ${active.length} 个未结束项目，无法删除。请先将项目归档或删除后再操作。`,
      );
      return;
    }
    setDeletePack(pack);
  };

  const handleConfirmDelete = async () => {
    if (!deletePack) return;
    if (deletePack.custom) {
      await deleteCustomPack(deletePack.industryId);
    } else {
      await hideIndustryId(deletePack.industryId);
    }
    setDeletePack(null);
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2, flexWrap: 'wrap' }}>
        <Button component={Link} to="/dashboard" size="small" startIcon={<ArrowBackIcon />}>
          工作台
        </Button>
        <CategoryIcon color="action" />
        <Typography variant="h6">行业</Typography>
        <Chip size="small" label={`共 ${packs.length} 个`} variant="outlined" />
        <Button variant="contained" size="small" startIcon={<AddIcon />} onClick={() => setCreateOpen(true)}>
          新建行业
        </Button>
        <Box sx={{ flex: 1 }} />
      </Box>

      <TextField
        size="small"
        fullWidth
        placeholder="搜索行业 / 合规 / 痛点 / AI 切入点…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        InputProps={{
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon fontSize="small" />
            </InputAdornment>
          ),
        }}
        sx={{ mb: 2, maxWidth: 520 }}
      />

      {packs.length === 0 ? (
        <Paper sx={{ p: 4, textAlign: 'center' }}>
          <Typography variant="body2" color="text.secondary">
            未匹配到行业，换个关键词试试。
          </Typography>
        </Paper>
      ) : (
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell><strong>行业名称</strong></TableCell>
              <TableCell><strong>关联模型</strong></TableCell>
              <TableCell><strong>关联 SOP</strong></TableCell>
              <TableCell><strong>关联模板集</strong></TableCell>
              <TableCell><strong>模板数</strong></TableCell>
              <TableCell><strong>操作</strong></TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {packs.map((pk) => {
              const assocNames = resolveAssocName(pk.industryId);
              return (
                <TableRow
                  key={pk.industryId}
                  hover
                  sx={{ cursor: 'pointer' }}
                  onClick={() => setSelected(pk)}
                >
                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                      <Typography fontWeight={700}>{pk.name}</Typography>
                      {pk.custom && (
                        <Chip size="small" label="自定义" color="secondary" variant="outlined" />
                      )}
                      {isSensitive(pk) && (
                        <Chip size="small" icon={<LockIcon fontSize="small" />} label="强制本地" color="error" />
                      )}
                    </Box>
                  </TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    {assocNames.model ? (
                      <Chip size="small" label={assocNames.model} color="primary" />
                    ) : (
                      <Chip size="small" label="未关联" variant="outlined" sx={{ opacity: 0.6, fontStyle: 'italic' }} />
                    )}
                  </TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    {assocNames.sop ? (
                      <Chip size="small" label={assocNames.sop} color="success" />
                    ) : (
                      <Chip size="small" label="未关联" variant="outlined" sx={{ opacity: 0.6, fontStyle: 'italic' }} />
                    )}
                  </TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    {assocNames.templateSet ? (
                      <Chip size="small" label={assocNames.templateSet} color="warning" />
                    ) : (
                      <Chip size="small" label="未关联" variant="outlined" sx={{ opacity: 0.6, fontStyle: 'italic' }} />
                    )}
                  </TableCell>
                  <TableCell>{assocNames.templateCount}</TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <Stack direction="row" spacing={0.5}>
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<FolderOpenIcon />}
                        onClick={() => setMaterialPack(pk)}
                      >
                        查看资料
                      </Button>
                      <Button
                        size="small"
                        variant="outlined"
                        color="primary"
                        startIcon={<AddLinkIcon />}
                        onClick={() => setAssocPack(pk)}
                      >
                        管理关联
                      </Button>
                      <Button
                        size="small"
                        variant="outlined"
                        color="error"
                        startIcon={<DeleteIcon />}
                        onClick={() => handleDeleteClick(pk)}
                      >
                        删除
                      </Button>
                    </Stack>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}

      <IndustryPackDialog pack={selected} onClose={() => setSelected(null)} onBrowseProjects={() => navigate('/dashboard')} onEditMaterials={(p) => setMaterialPack(p)} onManageAssoc={(p) => setAssocPack(p)} />
      <CreatePackDialog open={createOpen} onClose={() => setCreateOpen(false)} onCreated={(p) => { setCreateOpen(false); setSelected(p); }} />
      <MaterialsDialog pack={materialPack} onClose={() => setMaterialPack(null)} />

      {/* v1.2.0：行业关联编辑（内置 + 自定义行业包均可写，决策 #7） */}
      <IndustryAssocEditor industryId={assocPack?.industryId ?? ''} open={!!assocPack} onClose={() => setAssocPack(null)} />

      {/* 删除行业确认 */}
      <Dialog open={!!deletePack} onClose={() => setDeletePack(null)} maxWidth="xs" fullWidth>
        <DialogTitle>删除行业</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2">
            确认删除行业「{deletePack?.name}」？{deletePack?.custom ? '该操作会同步删除其资料与关联配置，' : '该行业将从列表中移除，'}
            且不可恢复。
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeletePack(null)}>取消</Button>
          <Button color="error" variant="contained" onClick={handleConfirmDelete}>
            删除
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={!!deleteError} autoHideDuration={4000} onClose={() => setDeleteError('')}>
        <Alert severity="error" onClose={() => setDeleteError('')}>{deleteError}</Alert>
      </Snackbar>
    </Box>
  );
}

// ---------------------------------------------------------------------------
// 详情弹窗
// ---------------------------------------------------------------------------

function IndustryPackDialog({
  pack,
  onClose,
  onBrowseProjects,
  onEditMaterials,
  onManageAssoc,
}: {
  pack: IndustryPack | null;
  onClose: () => void;
  onBrowseProjects: () => void;
  onEditMaterials: (p: IndustryPack) => void;
  /** v1.2.0：管理行业关联（模型 / SOP / 模板集），内置 + 自定义包均可。 */
  onManageAssoc: (p: IndustryPack) => void;
}) {
  // 订阅版本，使关联/资料数量实时刷新
  useIndustryStore((s) => s.version);
  const liveMaterials = pack ? getPackMaterials(pack.industryId) : [];
  const liveAssoc = pack ? getAssoc(pack.industryId) : null;
  return (
    <Dialog open={!!pack} onClose={onClose} maxWidth="md" fullWidth scroll="paper">
      {pack && (
        <>
          <DialogTitle>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
              <Typography variant="h6">{pack.name}</Typography>
              {pack.custom && <Chip size="small" label="自定义" color="secondary" variant="outlined" />}
              <Chip size="small" label={pack.depth === 'deep' ? '深度包' : '基础包'} color={pack.depth === 'deep' ? 'error' : 'default'} variant="outlined" />
              <Chip size="small" label={`v${pack.version}`} variant="outlined" />
              {pack.status === 'draft' && <Chip size="small" label="草稿" color="warning" variant="outlined" />}
            </Box>
          </DialogTitle>
          <DialogContent dividers>
            {isSensitive(pack) && (
              <Alert severity="error" icon={<LockIcon />} sx={{ mb: 2 }}>
                敏感强约束 · 强制本地推理（数据不出安全域）。医疗 / 金融为系统自动识别的敏感行业。
              </Alert>
            )}

            {pack.description && (
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                {pack.description}
              </Typography>
            )}

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 2 }}>
              <Paper variant="outlined" sx={{ p: 1.5, flex: 1 }}>
                <Typography variant="caption" color="text.secondary">内置 SOP 模板数</Typography>
                <Typography variant="h6">{sopTemplateCount(pack)}</Typography>
                <Typography variant="caption" color="text.secondary">覆盖 {enrichedStageCount(pack)} 个阶段</Typography>
              </Paper>
              <Paper variant="outlined" sx={{ p: 1.5, flex: 1 }}>
                <Typography variant="caption" color="text.secondary">痛点 / 风险 / AI 切入点</Typography>
                <Typography variant="h6">
                  {pack.painPoints.length} / {pack.risks.length} / {pack.aiEntryPoints.length}
                </Typography>
                <Typography variant="caption" color="text.secondary">行业内置结构</Typography>
              </Paper>
              <Paper variant="outlined" sx={{ p: 1.5, flex: 1 }}>
                <Typography variant="caption" color="text.secondary">行业资料</Typography>
                <Typography variant="h6">{liveMaterials.length}</Typography>
                <Typography variant="caption" color="text.secondary">可预览 / 下载</Typography>
              </Paper>
            </Stack>

            <Section title="合规 / 强约束">
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                {pack.knowledge.policies.map((p) => (
                  <Chip key={p} size="small" label={p} variant="outlined" />
                ))}
                {pack.complianceChecks.map((c) => (
                  <Chip
                    key={c.id}
                    size="small"
                    label={`${c.text}（${c.severity === 'block' ? '阻断' : '警告'}·阶段${c.stage}）`}
                    color={c.severity === 'block' ? 'error' : 'warning'}
                    variant="outlined"
                  />
                ))}
              </Box>
            </Section>

            <Divider sx={{ my: 2 }} />

            <Grid container spacing={2}>
              <Grid item xs={12} md={4}>
                <Section title={`痛点（${pack.painPoints.length}）`}>
                  <List dense disablePadding>
                    {pack.painPoints.map((p) => (
                      <ListItem key={p.id} disableGutters>
                        <ListItemText
                          primary={p.title}
                          primaryTypographyProps={{ variant: 'body2' }}
                          secondary={p.quantified ? `${p.quantified}${p.stageHint ? ` · 阶段${p.stageHint.join('/')}` : ''}` : p.stageHint ? `阶段${p.stageHint.join('/')}` : undefined}
                          secondaryTypographyProps={{ variant: 'caption' }}
                        />
                      </ListItem>
                    ))}
                    {pack.painPoints.length === 0 && <Typography variant="caption" color="text.secondary">—</Typography>}
                  </List>
                </Section>
              </Grid>
              <Grid item xs={12} md={4}>
                <Section title={`风险点（${pack.risks.length}）`}>
                  <List dense disablePadding>
                    {pack.risks.map((r) => (
                      <ListItem key={r.id} disableGutters>
                        <ListItemText
                          primary={r.title}
                          primaryTypographyProps={{ variant: 'body2' }}
                          secondary={r.stageHint ? `阶段${r.stageHint.join('/')}` : undefined}
                          secondaryTypographyProps={{ variant: 'caption' }}
                        />
                        <Chip size="small" label={r.level} color={r.level === '高' ? 'error' : r.level === '中' ? 'warning' : 'default'} />
                      </ListItem>
                    ))}
                    {pack.risks.length === 0 && <Typography variant="caption" color="text.secondary">—</Typography>}
                  </List>
                </Section>
              </Grid>
              <Grid item xs={12} md={4}>
                <Section title={`AI 切入点（${pack.aiEntryPoints.length}）`}>
                  <List dense disablePadding>
                    {pack.aiEntryPoints.map((a) => (
                      <ListItem key={a.id} disableGutters>
                        <ListItemText
                          primary={a.title}
                          primaryTypographyProps={{ variant: 'body2' }}
                          secondary={a.stageHint ? `阶段${a.stageHint.join('/')}` : undefined}
                          secondaryTypographyProps={{ variant: 'caption' }}
                        />
                      </ListItem>
                    ))}
                    {pack.aiEntryPoints.length === 0 && <Typography variant="caption" color="text.secondary">—</Typography>}
                  </List>
                </Section>
              </Grid>
            </Grid>

            {/* v1.2.0：关联配置小节（模型 / SOP / 模板集 三件套） */}
            <Divider sx={{ my: 2 }} />
            <Section title="关联配置（行业 1:1 绑定 模型 / SOP / 模板集）">
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                <IndustryAssocChips industryId={pack.industryId} size="medium" />
                <Button
                  size="small"
                  variant="contained"
                  startIcon={<AddLinkIcon />}
                  onClick={() => onManageAssoc(pack)}
                >
                  管理关联
                </Button>
              </Box>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                {liveAssoc?.modelId || liveAssoc?.sopId || liveAssoc?.templateSetId
                  ? '点击上方可更换或取消关联；已关联的 Chip 可跳转至对应实体。'
                  : '尚未绑定任何模型 / SOP / 模板集，点击「管理关联」进行配置。'}
              </Typography>
            </Section>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => onEditMaterials(pack)}>编辑资料</Button>
            <Button onClick={onBrowseProjects}>浏览项目</Button>
            {/* v1.2.0：管理关联（内置 + 自定义行业包均可写，决策 #7） */}
            <Button onClick={() => onManageAssoc(pack)} startIcon={<AddLinkIcon />} variant="outlined">
              管理关联
            </Button>
            <Button onClick={onClose} variant="contained">关闭</Button>
          </DialogActions>
        </>
      )}
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// 创建自定义行业包 Dialog
// ---------------------------------------------------------------------------

export function CreatePackDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (p: IndustryPack) => void;
}) {
  const createCustomPack = useIndustryStore((s) => s.createCustomPack);
  const bump = useIndustryStore((s) => s.bump);

  // 关联下拉数据源（v1.2.0：新建行业时即可绑定 模型 / SOP / 模板集）
  const aiModels = useAiModelStore((s) => s.aiModels);
  const sops = useSopStore((s) => s.sops);
  const templateSets = useTemplateSetStore((s) => s.templateSets);
  const hydrateAi = useAiModelStore((s) => s.hydrate);
  const hydrateSop = useSopStore((s) => s.hydrate);
  const hydrateTs = useTemplateSetStore((s) => s.hydrate);

  const [name, setName] = useState('');
  const [id, setId] = useState('');
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [modelId, setModelId] = useState('');
  const [sopId, setSopId] = useState('');
  const [templateSetId, setTemplateSetId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // 打开时确保三个关联源已 hydrate（幂等），下拉才会有可选项。
  useEffect(() => {
    if (!open) return;
    if (!useAiModelStore.getState().loaded) void hydrateAi();
    if (!useSopStore.getState().loaded) void hydrateSop();
    if (!useTemplateSetStore.getState().loaded) void hydrateTs();
  }, [open, hydrateAi, hydrateSop, hydrateTs]);

  const existingIds = useMemo(
    () => new Set(listIndustryPacks().map((p) => p.industryId)),
    // listIndustryPacks 依赖 store 版本，这里在 open 时重新计算
    [open],
  );

  const reset = () => {
    setName('');
    setId('');
    setDescription('');
    setFiles([]);
    setModelId('');
    setSopId('');
    setTemplateSetId('');
    setError('');
    setBusy(false);
  };

  const handleCreate = async () => {
    if (!name.trim()) return setError('请填写行业名称');
    if (!id.trim()) return setError('请填写行业 ID');
    if (!/^[a-z0-9][a-z0-9_-]*$/.test(id.trim())) return setError('行业 ID 仅限小写字母/数字/连字符，且以字母或数字开头');
    if (existingIds.has(id.trim())) return setError('该行业 ID 已存在，请换一个');
    setBusy(true);
    setError('');
    try {
      const pack = await createCustomPack(name.trim(), id.trim(), description.trim(), files);
      // 写入行业关联（单写者双写，空值=不关联）。走 v1.2.0 既有 setAssoc，不绕开。
      await setAssoc(pack.industryId, {
        modelId: modelId || null,
        sopId: sopId || null,
        templateSetId: templateSetId || null,
      });
      bump();
      reset();
      onCreated(pack);
    } catch (e) {
      setError('创建失败：' + (e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>新建自定义行业</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ mt: 0.5 }}>
          <TextField
            label="行业名称"
            required
            fullWidth
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="例如：保险科技"
          />
          <TextField
            label="行业 ID / 英文名"
            required
            fullWidth
            value={id}
            onChange={(e) => setId(e.target.value)}
            placeholder="例如：insurtech（用于生成 industryId）"
            helperText="仅限小写字母、数字、连字符；创建后不可修改"
          />
          <TextField
            label="行业简介"
            fullWidth
            multiline
            minRows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="描述该行业的业务特点、合规要点、典型痛点…"
          />

          {/* v1.2.0：新建行业时即可绑定 模型 / SOP / 模板集（不关联则留空） */}
          <FormControl fullWidth size="small">
            <InputLabel id="assoc-model-label">关联 AI 模型</InputLabel>
            <Select
              labelId="assoc-model-label"
              label="关联 AI 模型"
              value={modelId}
              onChange={(e) => setModelId(e.target.value)}
            >
              <MenuItem value=""><em>不关联</em></MenuItem>
              {aiModels.map((m) => (
                <MenuItem key={m.id} value={m.id}>{m.name}</MenuItem>
              ))}
            </Select>
          </FormControl>
          <FormControl fullWidth size="small">
            <InputLabel id="assoc-sop-label">关联 SOP</InputLabel>
            <Select
              labelId="assoc-sop-label"
              label="关联 SOP"
              value={sopId}
              onChange={(e) => setSopId(e.target.value)}
            >
              <MenuItem value=""><em>不关联</em></MenuItem>
              {sops.map((s) => (
                <MenuItem key={s.id} value={s.id}>{s.title}</MenuItem>
              ))}
            </Select>
          </FormControl>
          <FormControl fullWidth size="small">
            <InputLabel id="assoc-templateSet-label">关联模板集</InputLabel>
            <Select
              labelId="assoc-templateSet-label"
              label="关联模板集"
              value={templateSetId}
              onChange={(e) => setTemplateSetId(e.target.value)}
            >
              <MenuItem value=""><em>不关联</em></MenuItem>
              {templateSets.map((t) => (
                <MenuItem key={t.id} value={t.id}>{t.name}</MenuItem>
              ))}
            </Select>
          </FormControl>

          <Box>
            <Button component="label" variant="outlined" startIcon={<UploadFileIcon />}>
              上传行业资料（可多选）
              <input
                hidden
                type="file"
                multiple
                accept={ACCEPT}
                onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
              />
            </Button>
            {files.length > 0 && (
              <Box sx={{ mt: 1 }}>
                {files.map((f) => (
                  <Chip key={f.name + f.size} size="small" label={f.name} sx={{ mr: 0.5, mb: 0.5 }} onDelete={() => setFiles((prev) => prev.filter((x) => x !== f))} />
                ))}
              </Box>
            )}
            <FormHelperText>支持 docx / xlsx / pdf / pptx / txt / zip</FormHelperText>
          </Box>
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>取消</Button>
        <Button onClick={handleCreate} variant="contained" disabled={busy}>
          {busy ? '创建中…' : '创建'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// 编辑资料 Dialog（预览 / 下载 / 删除 / 追加 / 描述标签）
// ---------------------------------------------------------------------------

function MaterialsDialog({ pack, onClose }: { pack: IndustryPack | null; onClose: () => void }) {
  const addPackMaterials = useIndustryStore((s) => s.addPackMaterials);
  const updatePackMaterial = useIndustryStore((s) => s.updatePackMaterial);
  const deletePackMaterial = useIndustryStore((s) => s.deletePackMaterial);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');
  const [txtPreview, setTxtPreview] = useState<{ name: string; text: string } | null>(null);
  const [tagInput, setTagInput] = useState<Record<string, string>>({});
  const [descInput, setDescInput] = useState<Record<string, string>>({});

  // 订阅 store 版本，使资料列表实时刷新
  useIndustryStore((s) => s.version);
  const materials = pack ? getPackMaterials(pack.industryId) : [];

  if (!pack) return null;

  const handleAdd = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setBusy(true);
    try {
      await addPackMaterials(pack.industryId, Array.from(fileList));
      setToast(`已添加 ${fileList.length} 个资料`);
    } finally {
      setBusy(false);
    }
  };

  const handlePreview = (m: PackMaterial) => {
    const text = previewMaterial(m);
    if (text !== null) setTxtPreview({ name: m.originalName, text });
  };

  const handleDelete = async (id: string) => {
    await deletePackMaterial(id);
    setToast('已删除资料');
  };

  const handleSaveMeta = async (m: PackMaterial) => {
    const description = descInput[m.id];
    const tags = tagInput[m.id]?.split(/[,，\s]+/).map((t) => t.trim()).filter(Boolean);
    await updatePackMaterial(m.id, {
      ...(description !== undefined ? { description } : {}),
      ...(tags !== undefined ? { tags } : {}),
    });
    setToast('已保存资料信息');
  };

  return (
    <>
      <Dialog open={!!pack} onClose={onClose} maxWidth="sm" fullWidth>
        <DialogTitle>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Typography variant="h6">行业资料</Typography>
            <Chip size="small" label={pack.name} variant="outlined" />
          </Box>
          <Typography variant="caption" color="text.secondary">
            仅维护「行业资料」，元信息（名称/阶段增强等）不可修改
          </Typography>
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <Box>
              <Button component="label" variant="outlined" startIcon={<UploadFileIcon />} disabled={busy}>
                追加资料（可多选）
                <input hidden type="file" multiple accept={ACCEPT} onChange={(e) => handleAdd(e.target.files)} />
              </Button>
              <FormHelperText>支持 docx / xlsx / pdf / pptx / txt / zip</FormHelperText>
            </Box>

            <Divider />

            {materials.length === 0 ? (
              <Typography variant="body2" color="text.secondary">暂无资料，点击上方按钮上传。</Typography>
            ) : (
              <List disablePadding>
                {materials.map((m) => (
                  <ListItem
                    key={m.id}
                    divider
                    secondaryAction={
                      <Box>
                        <Tooltip title={m.kind === 'txt' ? '预览' : '在新标签打开'}>
                          <IconButton size="small" onClick={() => handlePreview(m)}>
                            <VisibilityIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="下载">
                          <IconButton size="small" onClick={() => downloadMaterial(m)}>
                            <DownloadIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="删除">
                          <IconButton size="small" color="error" onClick={() => handleDelete(m.id)}>
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </Box>
                    }
                  >
                    <ListItemText
                      primary={
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <DescriptionIcon fontSize="small" color="action" />
                          <span>{m.originalName}</span>
                          <Chip size="small" label={m.kind} variant="outlined" />
                        </Box>
                      }
                      secondaryTypographyProps={{ component: 'div' }}
                      secondary={
                        <Box sx={{ mt: 0.5 }}>
                          <Typography variant="caption" color="text.secondary">
                            {(m.size / 1024).toFixed(1)} KB · {m.createdAt}
                            {m.tags?.length ? ' · ' + m.tags.join('/') : ''}
                          </Typography>
                          <TextField
                            size="small"
                            fullWidth
                            margin="dense"
                            placeholder="资料描述"
                            defaultValue={m.description ?? ''}
                            onChange={(e) => setDescInput((p) => ({ ...p, [m.id]: e.target.value }))}
                          />
                          <TextField
                            size="small"
                            fullWidth
                            placeholder="分类标签（逗号分隔）"
                            defaultValue={(m.tags ?? []).join('、')}
                            onChange={(e) => setTagInput((p) => ({ ...p, [m.id]: e.target.value }))}
                            onBlur={() => handleSaveMeta(m)}
                          />
                        </Box>
                      }
                    />
                  </ListItem>
                ))}
              </List>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} variant="contained">完成</Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={!!toast} autoHideDuration={1500} onClose={() => setToast('')} message={toast} />

      <Dialog open={!!txtPreview} onClose={() => setTxtPreview(null)} maxWidth="sm" fullWidth>
        <DialogTitle>{txtPreview?.name}</DialogTitle>
        <DialogContent dividers>
          <Box component="pre" sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontSize: 13, m: 0 }}>
            {txtPreview?.text}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setTxtPreview(null)} variant="contained">关闭</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

/** 带小标题的内容小节。 */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Box>
      <Typography variant="subtitle2" gutterBottom>{title}</Typography>
      {children}
    </Box>
  );
}
