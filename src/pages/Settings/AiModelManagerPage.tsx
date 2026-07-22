// ============================================================================
// AiModelManagerPage —— AI 模型配置（v1.2.0，模块 D）
// 路由 /settings/ai-models。列表展示云上 / 本地模型，支持新增 / 编辑 / 删除；
// apiKey 以密码框呈现（不回显，明文落 IndexedDB，决策 #8）；
// 支持 ?industry=<id> 过滤高亮该行业关联的模型（模块 E）。
// ============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Box,
  Typography,
  Paper,
  Chip,
  TextField,
  MenuItem,
  Button,
  Stack,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  IconButton,
  InputAdornment,
  FormControl,
  FormControlLabel,
  RadioGroup,
  Radio,
  Alert,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import SmartToyIcon from '@mui/icons-material/SmartToy';
import CloudIcon from '@mui/icons-material/Cloud';
import DnsIcon from '@mui/icons-material/Dns';
import Visibility from '@mui/icons-material/Visibility';
import VisibilityOff from '@mui/icons-material/VisibilityOff';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { Link } from 'react-router-dom';
import { useAiModelStore } from '../../store/useAiModelStore';
import { useIndustryFilter } from '../../hooks/useIndustryFilter';
import { getAssoc } from '../../services/industryAssocService';
import { INDUSTRY_LABELS } from '../../data/industryPacks';
import type { AiModel, AiModelType } from '../../types/aiModel';

/** 生成模型 id。 */
function genId(): string {
  return `aimodel-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** AI 模型配置页。 */
export function AiModelManagerPage() {
  const aiModels = useAiModelStore((s) => s.aiModels);
  const hydrate = useAiModelStore((s) => s.hydrate);
  const saveAiModel = useAiModelStore((s) => s.saveAiModel);
  const deleteAiModel = useAiModelStore((s) => s.deleteAiModel);

  const industryFilter = useIndustryFilter();
  const assocModelId = industryFilter ? getAssoc(industryFilter).modelId : undefined;
  // ?industry= 时仅展示该行业关联的 1 个模型（1:1）；无关联则空。
  const visibleModels = industryFilter ? (assocModelId ? aiModels.filter((m) => m.id === assocModelId) : []) : aiModels;

  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<AiModel | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<AiModel | null>(null);

  useEffect(() => {
    if (!useAiModelStore.getState().loaded) void hydrate();
  }, [hydrate]);

  const handleNew = () => {
    setEditing(null);
    setEditorOpen(true);
  };

  const handleEdit = (m: AiModel) => {
    setEditing(m);
    setEditorOpen(true);
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    await deleteAiModel(confirmDelete.id);
    setConfirmDelete(null);
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2, flexWrap: 'wrap' }}>
        <Button component={Link} to="/settings" size="small" startIcon={<ArrowBackIcon />}>
          设置
        </Button>
        <SmartToyIcon color="action" />
        <Typography variant="h6">AI 模型</Typography>
        <Chip size="small" label={`共 ${aiModels.length} 个`} variant="outlined" />
        <Box sx={{ flex: 1 }} />
        <Button variant="contained" startIcon={<AddIcon />} onClick={handleNew}>
          新增模型
        </Button>
      </Box>

      {industryFilter && (
        <Alert severity="info" sx={{ mb: 2 }} onClose={() => undefined}>
          已按行业「{INDUSTRY_LABELS[industryFilter] ?? industryFilter}」过滤：仅展示其关联的模型
          {assocModelId ? `（${aiModels.find((m) => m.id === assocModelId)?.name ?? assocModelId}）` : '（未关联）'}。
        </Alert>
      )}

      {visibleModels.length === 0 ? (
        <Paper sx={{ p: 4, textAlign: 'center' }}>
          <Typography variant="body2" color="text.secondary">
            {industryFilter
              ? '该行业未关联任何 AI 模型，请在「行业」页配置其关联。'
              : '尚无 AI 模型，点击右上角「新增模型」添加本地或云端模型。'}
          </Typography>
        </Paper>
      ) : (
        <TableContainer component={Paper} variant="outlined" sx={{ overflowX: 'auto' }}>
          <Table size="small" aria-label="AI 模型列表" sx={{ minWidth: 720, tableLayout: 'fixed' }}>
            <TableHead>
              <TableRow>
                <TableCell sx={{ width: '22%' }}>模型名称</TableCell>
                <TableCell sx={{ width: '10%' }}>类型</TableCell>
                <TableCell sx={{ width: '20%' }}>模型名</TableCell>
                <TableCell sx={{ width: '26%' }}>服务地址 / 网关</TableCell>
                <TableCell sx={{ width: '12%' }}>API Key</TableCell>
                <TableCell sx={{ width: '10%' }} align="right">操作</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {visibleModels.map((m) => {
                const highlighted = !!industryFilter && assocModelId === m.id;
                return (
                  <TableRow
                    key={m.id}
                    hover
                    sx={highlighted ? { bgcolor: 'action.selected' } : undefined}
                  >
                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        {m.type === 'local' ? (
                          <DnsIcon fontSize="small" color="action" />
                        ) : (
                          <CloudIcon fontSize="small" color="action" />
                        )}
                        <Typography fontWeight={700} noWrap title={m.name}>
                          {m.name}
                        </Typography>
                        {highlighted && (
                          <Chip size="small" label="当前行业关联" color="primary" variant="outlined" />
                        )}
                      </Box>
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={m.type === 'local' ? '本地' : '云端'}
                        color={m.type === 'local' ? 'default' : 'primary'}
                        variant="outlined"
                      />
                    </TableCell>
                    <TableCell sx={{ fontFamily: 'monospace', color: 'text.secondary' }}>
                      <Typography noWrap variant="body2" title={m.modelName || undefined}>
                        {m.modelName || '—'}
                      </Typography>
                    </TableCell>
                    <TableCell sx={{ color: 'text.secondary' }}>
                      <Typography noWrap variant="body2" title={m.baseUrl || undefined}>
                        {m.baseUrl || '—'}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={m.apiKey ? '已配置' : '未配置'}
                        color={m.apiKey ? 'success' : 'default'}
                        variant="outlined"
                      />
                    </TableCell>
                    <TableCell align="right">
                      <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                        <Tooltip title="编辑">
                          <IconButton size="small" color="primary" onClick={() => handleEdit(m)}>
                            <EditIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="删除">
                          <IconButton size="small" color="error" onClick={() => setConfirmDelete(m)}>
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </Stack>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      <AiModelEditor
        open={editorOpen}
        initial={editing}
        onClose={() => setEditorOpen(false)}
        onSave={async (m) => {
          await saveAiModel(m);
          setEditorOpen(false);
        }}
      />

      <Dialog open={!!confirmDelete} onClose={() => setConfirmDelete(null)} maxWidth="xs" fullWidth>
        <DialogTitle>删除 AI 模型</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2">
            确认删除模型「{confirmDelete?.name}」？该操作不可撤销，且会解除行业对其的关联。
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmDelete(null)}>取消</Button>
          <Button color="error" variant="contained" onClick={handleDelete}>
            删除
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

// ---------------------------------------------------------------------------
// 新增 / 编辑对话框
// ---------------------------------------------------------------------------

function AiModelEditor({
  open,
  initial,
  onClose,
  onSave,
}: {
  open: boolean;
  initial: AiModel | null;
  onClose: () => void;
  onSave: (m: AiModel) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [type, setType] = useState<AiModelType>('local');
  const [baseUrl, setBaseUrl] = useState('');
  const [modelName, setModelName] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [note, setNote] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // 打开时按 initial 初始化表单；编辑时用 existing apiKey 预填（不回显）。
  useEffect(() => {
    if (!open) return;
    setError('');
    setShowKey(false);
    setBusy(false);
    setName(initial?.name ?? '');
    setType(initial?.type ?? 'local');
    setBaseUrl(initial?.baseUrl ?? (initial ? '' : 'http://localhost:11434'));
    setModelName(initial?.modelName ?? '');
    setApiKey(initial?.apiKey ?? '');
    setNote(initial?.note ?? '');
  }, [open, initial]);

  const handleSave = async () => {
    if (!name.trim()) return setError('请填写模型名称');
    if (!modelName.trim()) return setError('请填写模型名（如 qwen-max / llama3）');
    if (type === 'cloud' && !apiKey.trim()) return setError('云端模型需填写 API Key');
    setBusy(true);
    setError('');
    try {
      const model: AiModel = {
        id: initial?.id ?? genId(),
        name: name.trim(),
        type,
        baseUrl: baseUrl.trim(),
        modelName: modelName.trim(),
        // apiKey 明文字段（决策 #8：原型阶段明文落 IndexedDB；UI 不回显）。
        apiKey: type === 'cloud' ? apiKey : apiKey || '',
        note: note.trim() || undefined,
        // 反向关联行业（与种子一致；默认空，由 industryAssocService 双写维护）。
        industryIds: [],
      };
      await onSave(model);
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败');
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{initial ? '编辑 AI 模型' : '新增 AI 模型'}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ mt: 0.5 }}>
          <TextField
            label="模型名称"
            required
            fullWidth
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="例如：本地 Ollama Qwen"
          />

          <FormControl component="fieldset">
            <Typography variant="caption" color="text.secondary">类型</Typography>
            <RadioGroup row value={type} onChange={(e) => setType(e.target.value as AiModelType)}>
              <FormControlLabel value="local" control={<Radio />} label="本地" />
              <FormControlLabel value="cloud" control={<Radio />} label="云端" />
            </RadioGroup>
          </FormControl>

          <TextField
            label="模型名"
            required
            fullWidth
            value={modelName}
            onChange={(e) => setModelName(e.target.value)}
            placeholder="例如：qwen-max / qwen2.5:14b / llama3"
          />

          <TextField
            label="服务地址 / 网关"
            fullWidth
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="本地 http://localhost:11434；云端填网关地址"
          />

          <TextField
            label="API Key"
            fullWidth
            type={showKey ? 'text' : 'password'}
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder={type === 'cloud' ? '云端必填' : '本地可空'}
            InputProps={{
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton
                    aria-label={showKey ? '隐藏 API Key' : '显示 API Key'}
                    onClick={() => setShowKey((s) => !s)}
                    edge="end"
                    size="small"
                  >
                    {showKey ? <VisibilityOff fontSize="small" /> : <Visibility fontSize="small" />}
                  </IconButton>
                </InputAdornment>
              ),
            }}
            helperText="原型阶段明文存储于本地数据库，不回显。"
          />

          <TextField
            label="备注"
            fullWidth
            multiline
            minRows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="可选：用途说明 / 适用场景"
          />

          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>取消</Button>
        <Button onClick={handleSave} variant="contained" disabled={busy}>
          {busy ? '保存中…' : '保存'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
