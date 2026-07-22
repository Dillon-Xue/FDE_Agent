// ============================================================================
// SopEditPage —— 新建 / 编辑 SOP（v1.1.0，SOP 模块）
// 表单：标题 / Markdown 正文 / 关联行业。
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
  Chip,
  CircularProgress,
  Snackbar,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Checkbox,
  ListItemText,
  OutlinedInput,
  FormHelperText,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import SaveIcon from '@mui/icons-material/Save';
import { routes } from '../../routes';
import { useSopStore } from '../../store/useSopStore';
import { SopEditor } from '../../components/sop/SopEditor';
import { listIndustryPacks } from '../../data/industryPacks';
import { getAssoc } from '../../services/industryAssocService';

/** 新建 / 编辑 SOP 页。 */
export function SopEditPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const sops = useSopStore((s) => s.sops);
  const hydrate = useSopStore((s) => s.hydrate);
  const upsertSop = useSopStore((s) => s.upsertSop);
  const linkIndustry = useSopStore((s) => s.linkIndustry);
  const unlinkIndustry = useSopStore((s) => s.unlinkIndustry);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [linkedIndustryIds, setLinkedIndustryIds] = useState<string[]>([]);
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
        setContent(sop.content);
        setLinkedIndustryIds(sop.industryIds ?? []);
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
    const created = await upsertSop({
      id,
      title: title.trim(),
      content,
      source: id ? undefined : 'user',
      industryIds: id ? undefined : linkedIndustryIds,
    });
    setBusy(false);
    setToast('已保存');
    navigate(routes.sopDetail(created.id));
  };

  const industries = listIndustryPacks();

  const handleIndustryChange = async (value: string[]) => {
    if (!id) {
      // 新建 SOP：仅更新本地状态，保存时通过 upsertSop 写入 industryIds
      setLinkedIndustryIds(value);
      return;
    }
    const prev = new Set(linkedIndustryIds);
    const next = new Set(value);
    const added = Array.from(next).filter((x) => !prev.has(x));
    const removed = Array.from(prev).filter((x) => !next.has(x));

    // 新增行业前校验：若该行业已关联其他 SOP，则阻止。
    for (const industryId of added) {
      const assoc = getAssoc(industryId);
      if (assoc.sopId && assoc.sopId !== id) {
        const otherSop = sops.find((s) => s.id === assoc.sopId);
        setToast(`行业「${industries.find((p) => p.industryId === industryId)?.name ?? industryId}」已关联 SOP「${otherSop?.title ?? assoc.sopId}」，请先取消其原关联。`);
        return;
      }
    }

    setLinkedIndustryIds(value);
    for (const industryId of added) {
      try {
        await linkIndustry(id, industryId);
      } catch (e) {
        setToast(e instanceof Error ? e.message : '关联行业失败');
        setLinkedIndustryIds((prevIds) => prevIds.filter((x) => x !== industryId));
      }
    }
    for (const industryId of removed) {
      try {
        await unlinkIndustry(id, industryId);
      } catch (e) {
        setToast(e instanceof Error ? e.message : '取消关联失败');
      }
    }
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
        <TextField label="标题" required fullWidth value={title} onChange={(e) => setTitle(e.target.value)} sx={{ mb: 2 }} />
        <FormControl fullWidth>
          <InputLabel id="sop-industry-label">关联行业</InputLabel>
          <Select
            labelId="sop-industry-label"
            multiple
            value={linkedIndustryIds}
            onChange={(e) => handleIndustryChange(e.target.value as string[])}
            input={<OutlinedInput label="关联行业" />}
            renderValue={(selected) => (
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                {selected.length === 0 && <Typography variant="body2" color="text.secondary">未选择</Typography>}
                {selected.map((industryId) => {
                  const p = industries.find((x) => x.industryId === industryId);
                  return <Chip key={industryId} size="small" label={p?.name ?? industryId} />;
                })}
              </Box>
            )}
          >
            {industries.map((p) => (
              <MenuItem key={p.industryId} value={p.industryId}>
                <Checkbox checked={linkedIndustryIds.includes(p.industryId)} />
                <ListItemText primary={p.name} secondary={p.custom ? '自定义' : '内置'} />
              </MenuItem>
            ))}
          </Select>
          <FormHelperText>可多选；若行业已关联其他 SOP，需先取消其原关联</FormHelperText>
        </FormControl>
      </Paper>

      <SopEditor value={content} onChange={setContent} />

      <Snackbar open={!!toast} autoHideDuration={2500} onClose={() => setToast('')} message={toast} />
    </Box>
  );
}
