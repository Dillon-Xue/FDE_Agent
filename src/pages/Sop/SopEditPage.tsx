// ============================================================================
// SopEditPage —— 新建 / 编辑 SOP（v1.1.0，SOP 模块）
// 表单：标题 / 分类（可新建）/ Markdown 正文 / 标签 / 状态。
// 保存经 useSopStore.upsertSop（自动维护 version 与历史快照）。
// ============================================================================

import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Box,
  Typography,
  Paper,
  Button,
  Stack,
  TextField,
  MenuItem,
  Chip,
  Divider,
  CircularProgress,
  Snackbar,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import SaveIcon from '@mui/icons-material/Save';
import { routes } from '../../routes';
import { useSopStore } from '../../store/useSopStore';
import { SopEditor } from '../../components/sop/SopEditor';
import type { SopStatus } from '../../types/sop';

const STATUS_OPTIONS: { value: SopStatus; label: string }[] = [
  { value: 'draft', label: '草稿' },
  { value: 'review', label: '评审中' },
  { value: 'published', label: '已发布' },
  { value: 'archived', label: '已归档' },
];

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** 新建 / 编辑 SOP 页。 */
export function SopEditPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const sops = useSopStore((s) => s.sops);
  const categories = useSopStore((s) => s.categories);
  const hydrate = useSopStore((s) => s.hydrate);
  const upsertSop = useSopStore((s) => s.upsertSop);
  const saveCategory = useSopStore((s) => s.saveCategory);

  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [status, setStatus] = useState<SopStatus>('draft');
  const [tagsText, setTagsText] = useState('');
  const [content, setContent] = useState('');
  const [newCat, setNewCat] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [toast, setToast] = useState('');

  useEffect(() => {
    if (!useSopStore.getState().loaded) hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (id) {
      const sop = useSopStore.getState().sops.find((s) => s.id === id);
      if (sop) {
        setTitle(sop.title);
        setCategoryId(sop.categoryId ?? '');
        setStatus(sop.status);
        setTagsText(sop.tags.join('、'));
        setContent(sop.content);
      }
    }
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const handleSave = async () => {
    if (!title.trim()) {
      setToast('请填写标题');
      return;
    }
    setBusy(true);
    const tags = tagsText.split(/[,，\s]+/).map((t) => t.trim()).filter(Boolean);
    const created = await upsertSop({
      id,
      title: title.trim(),
      categoryId: categoryId || undefined,
      content,
      tags,
      status,
      source: id ? undefined : 'user',
    });
    setBusy(false);
    setToast('已保存');
    navigate(routes.sopDetail(created.id));
  };

  const handleCreateCategory = async () => {
    if (!newCat.trim()) return;
    const c = { id: `cat-${uid('c')}`, name: newCat.trim() };
    await saveCategory(c);
    setCategoryId(c.id);
    setNewCat('');
  };

  if (!ready) {
    return (
      <Box sx={{ textAlign: 'center', py: 6 }}>
        <CircularProgress size={28} />
      </Box>
    );
  }

  return (
    <Box>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 2, flexWrap: 'wrap' }}>
        <Button startIcon={<ArrowBackIcon />} onClick={() => navigate(id ? routes.sopDetail(id) : routes.sop)}>返回</Button>
        <Typography variant="h6">{id ? '编辑 SOP' : '新建 SOP'}</Typography>
        <Box sx={{ flex: 1 }} />
        <Button variant="contained" startIcon={<SaveIcon />} disabled={busy} onClick={handleSave}>
          保存
        </Button>
      </Stack>

      <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
        <Stack spacing={2} sx={{ mb: 2 }}>
          <TextField label="标题" required fullWidth value={title} onChange={(e) => setTitle(e.target.value)} />
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField
              select
              label="分类"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              sx={{ minWidth: 200 }}
            >
              <MenuItem value="">未分类</MenuItem>
              {categories.map((c) => (<MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>))}
            </TextField>
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flex: 1 }}>
              <TextField
                label="新建分类"
                size="small"
                value={newCat}
                onChange={(e) => setNewCat(e.target.value)}
                placeholder="输入分类名后点 +"
                sx={{ flex: 1 }}
              />
              <Button variant="outlined" size="small" onClick={handleCreateCategory} disabled={!newCat.trim()}>+</Button>
            </Box>
            <TextField
              select
              label="状态"
              value={status}
              onChange={(e) => setStatus(e.target.value as SopStatus)}
              sx={{ minWidth: 160 }}
            >
              {STATUS_OPTIONS.map((o) => (<MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>))}
            </TextField>
          </Stack>
          <Box>
            <TextField
              label="标签（顿号 / 逗号 / 空格分隔）"
              fullWidth
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="如：审批、安全、阶段3"
            />
            <Box sx={{ mt: 0.5, display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
              {tagsText.split(/[,，\s]+/).map((t) => t.trim()).filter(Boolean).map((t) => (
                <Chip key={t} size="small" label={t} variant="outlined" />
              ))}
            </Box>
          </Box>
        </Stack>
      </Paper>

      <Divider sx={{ mb: 2 }} />

      <SopEditor value={content} onChange={setContent} />

      <Snackbar open={!!toast} autoHideDuration={1500} onClose={() => setToast('')} message={toast} />
    </Box>
  );
}
