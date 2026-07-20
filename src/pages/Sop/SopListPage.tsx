// ============================================================================
// SopListPage —— SOP 列表（v1.1.0，SOP 模块）
// 搜索 / 分类筛选 / 收藏置顶；新建 / 导入入口；点击进入详情。
// ============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Typography,
  Paper,
  Grid,
  TextField,
  InputAdornment,
  Button,
  Chip,
  Stack,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import AddIcon from '@mui/icons-material/Add';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import { routes } from '../../routes';
import { useSopStore } from '../../store/useSopStore';
import { SopListItem } from '../../components/sop/SopListItem';
import { SopImportDialog } from '../../components/sop/SopImportDialog';

/** SOP 列表页。 */
export function SopListPage() {
  const navigate = useNavigate();
  const sops = useSopStore((s) => s.sops);
  const categories = useSopStore((s) => s.categories);
  const hydrate = useSopStore((s) => s.hydrate);
  const toggleFavorite = useSopStore((s) => s.toggleFavorite);

  const [search, setSearch] = useState('');
  const [cat, setCat] = useState<string>('all');
  const [importOpen, setImportOpen] = useState(false);

  useEffect(() => {
    if (!useSopStore.getState().loaded) hydrate();
  }, [hydrate]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sops.filter((s) => {
      if (cat !== 'all' && s.categoryId !== cat) return false;
      if (q) {
        const hit =
          s.title.toLowerCase().includes(q) ||
          s.content.toLowerCase().includes(q) ||
          s.tags.some((t) => t.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [sops, search, cat]);

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2, flexWrap: 'wrap' }}>
        <Typography variant="h6">SOP</Typography>
        <Chip size="small" label={`共 ${sops.length} 条`} variant="outlined" />
        <Box sx={{ flex: 1 }} />
        <Button variant="outlined" startIcon={<UploadFileIcon />} onClick={() => setImportOpen(true)}>
          导入
        </Button>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => navigate(routes.sopNew)}>
          新建 SOP
        </Button>
      </Box>

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mb: 2 }}>
        <TextField
          size="small"
          placeholder="搜索标题 / 正文 / 标签…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          InputProps={{ startAdornment: (<InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment>) }}
          sx={{ flex: 1, maxWidth: 420 }}
        />
        <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
          <Chip label="全部分类" color={cat === 'all' ? 'primary' : 'default'} variant={cat === 'all' ? 'filled' : 'outlined'} onClick={() => setCat('all')} />
          {categories.map((c) => (
            <Chip
              key={c.id}
              label={c.name}
              color={cat === c.id ? 'primary' : 'default'}
              variant={cat === c.id ? 'filled' : 'outlined'}
              onClick={() => setCat(c.id)}
            />
          ))}
        </Box>
      </Stack>

      {filtered.length === 0 ? (
        <Paper sx={{ p: 4, textAlign: 'center' }}>
          <Typography variant="body2" color="text.secondary">
            暂无 SOP，点击「新建 SOP」或「导入」开始。
          </Typography>
        </Paper>
      ) : (
        <Grid container spacing={2}>
          {filtered.map((s) => (
            <Grid item xs={12} sm={6} md={4} key={s.id}>
              <SopListItem sop={s} onOpen={(id) => navigate(routes.sopDetail(id))} onToggleFavorite={toggleFavorite} />
            </Grid>
          ))}
        </Grid>
      )}

      <SopImportDialog open={importOpen} onClose={(createdId) => { setImportOpen(false); if (createdId) navigate(routes.sopDetail(createdId)); }} />
    </Box>
  );
}
