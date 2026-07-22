// ============================================================================
// SopListPage —— SOP 列表（v1.2.0，SOP 模块）
// 搜索 / 收藏置顶；新建 / 导入入口；点击进入详情。
// 列表化：每个完整 SOP 文档占一行（MUI Table），列：
//   标题 | 摘要 | 关联行业 Chip(s) | 操作（查看 / 编辑）。
// 不渲染任何「来源(seed/import/user)」标签。
// ============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Box,
  Typography,
  Paper,
  TextField,
  InputAdornment,
  Button,
  Chip,
  Stack,
  Alert,
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  Snackbar,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import AddIcon from '@mui/icons-material/Add';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import ClearIcon from '@mui/icons-material/ClearAll';
import { routes } from '../../routes';
import { useSopStore } from '../../store/useSopStore';
import { SopListItem } from '../../components/sop/SopListItem';
import { SopImportDialog } from '../../components/sop/SopImportDialog';
import { useIndustryFilter } from '../../hooks/useIndustryFilter';
import { INDUSTRY_LABELS } from '../../data/industryPacks';
import type { SopDoc } from '../../types/sop';

/** SOP 列表页。 */
export function SopListPage() {
  const navigate = useNavigate();
  const sops = useSopStore((s) => s.sops);
  const hydrate = useSopStore((s) => s.hydrate);
  const deleteSop = useSopStore((s) => s.deleteSop);
  const industryFilter = useIndustryFilter();
  const [, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<SopDoc | null>(null);
  const [deleteError, setDeleteError] = useState('');

  useEffect(() => {
    if (!useSopStore.getState().loaded) hydrate();
  }, [hydrate]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sops.filter((s) => {
      if (industryFilter && !s.industryIds.includes(industryFilter)) return false;
      if (q) {
        const hit =
          s.title.toLowerCase().includes(q) ||
          s.content.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [sops, search, industryFilter]);

  const clearIndustryFilter = () => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('industry');
      return next;
    });
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    try {
      await deleteSop(confirmDelete.id);
      setConfirmDelete(null);
    } catch (e) {
      setDeleteError((e as Error).message);
      setConfirmDelete(null);
    }
  };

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
          已按行业「{INDUSTRY_LABELS[industryFilter] ?? industryFilter}」过滤（仅展示其关联的 SOP）
        </Alert>
      )}

      <TextField
        size="small"
        placeholder="搜索标题 / 正文…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        InputProps={{ startAdornment: (<InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment>) }}
        sx={{ mb: 2, maxWidth: 420, width: '100%' }}
      />

      {filtered.length === 0 ? (
        <Paper sx={{ p: 4, textAlign: 'center' }}>
          <Typography variant="body2" color="text.secondary">
            暂无 SOP，点击「新建 SOP」或「导入」开始。
          </Typography>
        </Paper>
      ) : (
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell><strong>标题</strong></TableCell>
              <TableCell><strong>摘要</strong></TableCell>
              <TableCell><strong>关联行业</strong></TableCell>
              <TableCell><strong>操作</strong></TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {filtered.map((s) => (
              <SopListItem
                key={s.id}
                sop={s}
                onOpen={(id) => navigate(routes.sopDetail(id))}
                onEdit={(id) => navigate(routes.sopEdit(id))}
                onDelete={(id) => setConfirmDelete(sops.find((x) => x.id === id) ?? null)}
              />
            ))}
          </TableBody>
        </Table>
      )}

      <SopImportDialog open={importOpen} onClose={(createdId) => { setImportOpen(false); if (createdId) navigate(routes.sopDetail(createdId)); }} />

      {/* 删除 SOP 确认 */}
      <Dialog open={!!confirmDelete} onClose={() => setConfirmDelete(null)} maxWidth="xs" fullWidth>
        <DialogTitle>删除 SOP</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2">
            确认删除 SOP「{confirmDelete?.title}」？该操作会同步取消其行业关联，且不可恢复。
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmDelete(null)}>取消</Button>
          <Button color="error" variant="contained" onClick={handleDelete}>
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
