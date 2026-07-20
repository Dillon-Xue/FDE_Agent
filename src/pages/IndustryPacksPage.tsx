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

import React, { useMemo, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Box,
  Typography,
  Chip,
  Paper,
  Grid,
  Card,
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
import { IndustrySopLink } from '../components/industry/IndustrySopLink';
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

/** 模糊搜索过滤（name / policies / painPoints / aiEntryPoints）。 */
function filterPacks(query: string): IndustryPack[] {
  const q = query.trim().toLowerCase();
  if (!q) return listIndustryPacks();
  return listIndustryPacks().filter(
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
  const [sopLinkPack, setSopLinkPack] = useState<IndustryPack | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  // 订阅行业包 store 版本：自定义包/资料变更后强制重渲染。
  useIndustryStore((s) => s.version);

  const packs = useMemo(() => filterPacks(query), [query]);

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2, flexWrap: 'wrap' }}>
        <Button component={Link} to="/dashboard" size="small" startIcon={<ArrowBackIcon />}>
          工作台
        </Button>
        <CategoryIcon color="action" />
        <Typography variant="h6">行业</Typography>
        <Chip size="small" label={`共 ${listIndustryPacks().length} 个`} variant="outlined" />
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
        <Grid container spacing={2}>
          {packs.map((pk) => (
            <Grid item xs={12} sm={6} md={3} key={pk.industryId}>
              <Card
                onClick={() => setSelected(pk)}
                sx={{
                  p: 2,
                  cursor: 'pointer',
                  height: '100%',
                  border: '1px solid #E2E8F0',
                  '&:hover': { borderColor: '#2563EB', boxShadow: 1 },
                  display: 'flex',
                  flexDirection: 'column',
                }}
              >
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Typography fontWeight={700}>{pk.name}</Typography>
                  <Stack direction="row" spacing={0.5}>
                    {pk.custom && (
                      <Chip size="small" label="自定义" color="secondary" variant="outlined" />
                    )}
                    <Chip
                      size="small"
                      label={pk.depth === 'deep' ? '深' : '基础'}
                      color={pk.depth === 'deep' ? 'error' : 'default'}
                      variant="outlined"
                    />
                  </Stack>
                </Box>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                  {pk.knowledge.policies.slice(0, 2).join('、') || '通用合规'}
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                  痛点 {pk.painPoints.length} · 风险 {pk.risks.length} · AI {pk.aiEntryPoints.length}
                </Typography>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.5 }}>
                  {isSensitive(pk) && (
                    <Chip
                      size="small"
                      icon={<LockIcon fontSize="small" />}
                      label="强制本地"
                      color="error"
                    />
                  )}
                  <Chip
                    size="small"
                    icon={<DescriptionIcon fontSize="small" />}
                    label={`资料 ${(pk.materials ?? []).length}`}
                    variant="outlined"
                  />
                </Box>

                <Box
                  sx={{ display: 'flex', gap: 1, mt: 'auto', pt: 1.5 }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <Button
                    size="small"
                    variant="outlined"
                    fullWidth
                    startIcon={<FolderOpenIcon />}
                    onClick={() => setMaterialPack(pk)}
                  >
                    编辑资料
                  </Button>
                </Box>
              </Card>
            </Grid>
          ))}

          {/* 末尾：空白 + 号虚线卡片 → 创建自定义行业包 */}
          <Grid item xs={12} sm={6} md={3}>
            <Card
              onClick={() => setCreateOpen(true)}
              sx={{
                p: 2,
                height: '100%',
                minHeight: 150,
                cursor: 'pointer',
                border: '2px dashed #CBD5E1',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#64748B',
                '&:hover': { borderColor: '#2563EB', color: '#2563EB', background: '#F8FAFC' },
              }}
            >
              <AddIcon sx={{ fontSize: 40 }} />
              <Typography variant="body2" sx={{ mt: 1 }}>
                新建行业
              </Typography>
              <Typography variant="caption" color="text.secondary">
                上传你的行业资料
              </Typography>
            </Card>
          </Grid>
        </Grid>
      )}

      <IndustryPackDialog pack={selected} onClose={() => setSelected(null)} onBrowseProjects={() => navigate('/dashboard')} onEditMaterials={(p) => setMaterialPack(p)} onLinkSop={(p) => setSopLinkPack(p)} />
      <CreatePackDialog open={createOpen} onClose={() => setCreateOpen(false)} onCreated={(p) => { setCreateOpen(false); setSelected(p); }} />
      <MaterialsDialog pack={materialPack} onClose={() => setMaterialPack(null)} />

      {/* v1.1.0：自定义行业包 ↔ SOP 双向关联（内置 13 包只读） */}
      <IndustrySopLink industryId={sopLinkPack?.industryId ?? ''} open={!!sopLinkPack} onClose={() => setSopLinkPack(null)} />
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
  onLinkSop,
}: {
  pack: IndustryPack | null;
  onClose: () => void;
  onBrowseProjects: () => void;
  onEditMaterials: (p: IndustryPack) => void;
  /** v1.1.0：关联 SOP 入口（仅自定义包可用）。 */
  onLinkSop?: (p: IndustryPack) => void;
}) {
  // 订阅版本，使资料数量实时刷新
  useIndustryStore((s) => s.version);
  const liveMaterials = pack ? getPackMaterials(pack.industryId) : [];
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
          </DialogContent>
          <DialogActions>
            <Button onClick={() => onEditMaterials(pack)}>编辑资料</Button>
            <Button onClick={onBrowseProjects}>浏览项目</Button>
            {/* v1.1.0：仅自定义行业包可关联 SOP（内置 13 包只读） */}
            {pack.custom && onLinkSop && (
              <Button onClick={() => onLinkSop(pack)} startIcon={<AddLinkIcon />}>
                关联 SOP
              </Button>
            )}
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

function CreatePackDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (p: IndustryPack) => void;
}) {
  const createCustomPack = useIndustryStore((s) => s.createCustomPack);
  const [name, setName] = useState('');
  const [id, setId] = useState('');
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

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
